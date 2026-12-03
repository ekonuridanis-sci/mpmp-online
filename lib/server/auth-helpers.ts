import { db, newId, nowIso } from "./db";
import { decodeToken, createAccessToken } from "./security";
import { ApiError } from "./http";

export interface AuthUser {
  id: string;
  organization_id: string | null;
  email: string;
  full_name: string;
  is_active: boolean;
  roles: string[];
  permissions: string[];
  /** The access token's own jti -- batch 15, used by /auth/logout to revoke exactly this session. */
  sessionJti: string;
}

export async function loadUserById(userId: string): Promise<Omit<AuthUser, "sessionJti"> | null> {
  const rows = await db.sql<{
    id: string;
    organization_id: string | null;
    email: string;
    full_name: string;
    is_active: boolean;
  }>`SELECT id, organization_id, email, full_name, is_active FROM users WHERE id = ${userId}`;
  const user = rows[0];
  if (!user || !user.is_active) return null;

  const roleRows = await db.sql<{ code: string }>`
    SELECT r.code FROM roles r
    JOIN user_roles ur ON ur.role_id = r.id
    WHERE ur.user_id = ${user.id}
  `;
  const permRows = await db.sql<{ code: string }>`
    SELECT DISTINCT p.code FROM permissions p
    JOIN role_permissions rp ON rp.permission_id = p.id
    JOIN user_roles ur ON ur.role_id = rp.role_id
    WHERE ur.user_id = ${user.id}
  `;

  return {
    id: user.id,
    organization_id: user.organization_id,
    email: user.email,
    full_name: user.full_name,
    is_active: user.is_active,
    roles: roleRows.map((r) => r.code),
    permissions: permRows.map((p) => p.code),
  };
}

export async function getCurrentUser(req: Request): Promise<AuthUser> {
  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization");
  if (!authHeader || !authHeader.toLowerCase().startsWith("bearer ")) {
    throw new ApiError(401, "UNAUTHENTICATED", "Missing credentials");
  }
  const token = authHeader.slice(7).trim();
  let payload: { sub: string; type?: string; jti?: string };
  try {
    payload = (await decodeToken(token)) as { sub: string; type?: string; jti?: string };
  } catch {
    throw new ApiError(401, "INVALID_TOKEN", "Invalid or expired token");
  }

  // An mfa_challenge token must never be accepted as a bearer access
  // token -- it is only valid at /auth/mfa/challenge (batch 15).
  if (payload.type !== "access" || !payload.jti) {
    throw new ApiError(401, "INVALID_TOKEN", "Invalid or expired token");
  }

  // Session revocation check (batch 15): the token's jti must have a
  // live, non-revoked user_sessions row. A token minted before this
  // batch's deploy has no such row and is correctly rejected here -- see
  // the migration's disclosed deviation #6.
  const sessionRows = await db.sql<{ id: string }>`
    SELECT id FROM user_sessions WHERE jti = ${payload.jti} AND revoked = false AND expires_at > now()
  `;
  if (!sessionRows[0]) {
    throw new ApiError(401, "INVALID_TOKEN", "Session revoked or expired");
  }

  const user = await loadUserById(payload.sub);
  if (!user) {
    throw new ApiError(401, "UNAUTHENTICATED", "User not found or inactive");
  }
  return { ...user, sessionJti: payload.jti };
}

export function hasPermission(user: AuthUser, code: string): boolean {
  return user.permissions.includes(code) || user.permissions.includes("ALL") || user.roles.includes("SUPER_ADMIN");
}

export async function requirePermission(req: Request, code: string): Promise<AuthUser> {
  const user = await getCurrentUser(req);
  if (!hasPermission(user, code)) {
    throw new ApiError(403, "FORBIDDEN", `Missing permission: ${code}`);
  }
  return user;
}

/** Org scoping helper: SUPER_ADMIN sees everything; others are restricted to their own organization_id. */
export function scopeOrgId(user: AuthUser): string | null {
  if (user.roles.includes("SUPER_ADMIN")) return null;
  return user.organization_id;
}

const ACCESS_TOKEN_EXPIRE_MINUTES = 60;

function clientMeta(req: Request): { ip: string | null; userAgent: string | null } {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null;
  const userAgent = req.headers.get("user-agent");
  return { ip, userAgent };
}

// Shared by /auth/login (non-MFA path) and /auth/mfa/challenge (batch 15)
// -- mints a real access token and records the matching user_sessions row
// so it can later be listed and revoked.
export async function createSessionForUser(userId: string, req: Request): Promise<string> {
  const { token, jti } = await createAccessToken(userId);
  const { ip, userAgent } = clientMeta(req);
  const expiresAt = new Date(Date.now() + ACCESS_TOKEN_EXPIRE_MINUTES * 60 * 1000).toISOString();
  const now = nowIso();
  await db.sql`
    INSERT INTO user_sessions (id, user_id, refresh_token_hash, jti, ip_address, user_agent, expires_at, last_used_at, revoked, created_at, updated_at)
    VALUES (${newId()}, ${userId}, '', ${jti}, ${ip}, ${userAgent}, ${expiresAt}, ${now}, false, ${now}, ${now})
  `;
  return token;
}

export async function userOut(userId: string) {
  const authUser = await loadUserById(userId);
  if (!authUser) throw new Error("user disappeared after successful login");
  return {
    id: authUser.id,
    email: authUser.email,
    full_name: authUser.full_name,
    organization_id: authUser.organization_id,
    roles: authUser.roles,
    permissions: [...authUser.permissions].sort(),
  };
}
