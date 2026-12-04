import { db, newId, nowIso } from "./db";
import { decodeToken, createAccessToken } from "./security";
import { ApiError, RateLimitError } from "./http";
import { keyPrefixOf, verifyApiKey } from "./api-keys";
import { checkRateLimit, getClientIp, ipInRange } from "./rate-limit";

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
  /**
   * batch 18: "session" for a normal signed-in user (JWT + user_sessions
   * row); "api_key" for a machine/integration caller authenticated via
   * api_keys. Several self-service, identity-specific endpoints (change
   * password, MFA, session management) only make sense for a real human
   * and reject an api_key caller via requireHumanUser() below.
   */
  authMethod: "session" | "api_key";
}

export async function loadUserById(userId: string): Promise<Omit<AuthUser, "sessionJti" | "authMethod"> | null> {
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

  // batch 18: try a real JWT session token first -- the overwhelming
  // majority of traffic (every browser/UI request). An API key
  // (generateApiKey() in api-keys.ts -- 32 random bytes, base64url, no
  // dots) is not a well-formed JWT and decodeToken() throws on it, so
  // that failure falls through to the API-key path below instead of
  // failing the request outright. This keeps both credential kinds on
  // the same `Authorization: Bearer <value>` header/shape, matching the
  // STEP1 blueprint's API design table ("JWT ... untuk pengguna; API key
  // untuk mesin/integrasi") without inventing a second header convention.
  let payload: { sub: string; type?: string; jti?: string } | null = null;
  try {
    payload = (await decodeToken(token)) as { sub: string; type?: string; jti?: string };
  } catch {
    payload = null;
  }

  if (!payload) {
    return authenticateApiKey(req, token);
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
  return { ...user, sessionJti: payload.jti, authMethod: "session" };
}

interface ApiKeyAuthRow {
  id: string;
  key_hash: string;
  scopes: unknown;
  expires_at: string | null;
  revoked_at: string | null;
  rate_limit_override: number | null;
  allowed_ip_ranges: unknown;
  organization_id: string;
  client_name: string;
  client_is_active: boolean;
  client_deleted_at: string | null;
}

const DEFAULT_API_KEY_RATE_LIMIT_PER_MINUTE = Number(process.env.API_KEY_DEFAULT_RATE_LIMIT_PER_MINUTE) || 60;

// batch 18: makes api_keys (created/rotated/revoked since the "Add Users,
// Organizations, Settings & API Key management modules" batch, commit
// 00ed9de) actually able to authenticate a request. Until this, the
// entire feature was management-surface-only: an admin could create a
// key in Settings and be shown the raw value exactly once, but no code
// path anywhere ever accepted that value back -- every call made with it
// failed 401 UNAUTHENTICATED, indistinguishable from a typo. See the
// batch 18 delivery report for the full writeup of this gap.
async function authenticateApiKey(req: Request, rawKey: string): Promise<AuthUser> {
  if (!rawKey) throw new ApiError(401, "INVALID_TOKEN", "Invalid or expired token");

  // key_prefix narrows the search (it has its own index); it is NOT
  // guaranteed unique by itself (10 characters out of a 256-bit random
  // value -- collisions are vanishingly unlikely but not impossible by
  // construction), so every row sharing the prefix is still checked with
  // a real, timing-safe hash comparison (verifyApiKey) before any is
  // trusted. Never a bare `WHERE key_hash = <derived hash>` substitute
  // for that check.
  const prefix = keyPrefixOf(rawKey);
  const rows = await db.sql<ApiKeyAuthRow>`
    SELECT k.id, k.key_hash, k.scopes, k.expires_at, k.revoked_at, k.rate_limit_override, k.allowed_ip_ranges,
           c.organization_id, c.name AS client_name, c.is_active AS client_is_active, c.deleted_at AS client_deleted_at
    FROM api_keys k JOIN api_clients c ON c.id = k.api_client_id
    WHERE k.key_prefix = ${prefix}
  `;
  const match = rows.find((r) => verifyApiKey(rawKey, r.key_hash));
  if (!match) throw new ApiError(401, "INVALID_TOKEN", "Invalid or expired token");

  if (match.revoked_at) throw new ApiError(401, "INVALID_TOKEN", "API key has been revoked");
  if (match.expires_at && new Date(match.expires_at).getTime() < Date.now()) {
    throw new ApiError(401, "INVALID_TOKEN", "API key has expired");
  }
  if (match.client_deleted_at || !match.client_is_active) {
    throw new ApiError(401, "INVALID_TOKEN", "API client is inactive");
  }

  const ranges = Array.isArray(match.allowed_ip_ranges) ? (match.allowed_ip_ranges as string[]) : [];
  if (ranges.length > 0) {
    const ip = getClientIp(req);
    if (ip === "unknown" || !ranges.some((range) => ipInRange(ip, range))) {
      throw new ApiError(403, "FORBIDDEN", "Caller IP is not within this API key's allowed range");
    }
  }

  // The per-key rate_limit_override column existed since the key was
  // first portable (create/rotate both already stored it) but, like
  // authentication itself, was never actually enforced anywhere -- this
  // is the other half of finishing this feature, not a new column.
  const limit = match.rate_limit_override ?? DEFAULT_API_KEY_RATE_LIMIT_PER_MINUTE;
  const rl = checkRateLimit(`apikey:${match.id}`, limit, 60_000);
  if (!rl.allowed) {
    throw new RateLimitError("API key rate limit exceeded", rl.retryAfterSeconds);
  }

  await db.sql`UPDATE api_keys SET last_used_at = now() WHERE id = ${match.id}`;

  const scopes = Array.isArray(match.scopes) ? (match.scopes as string[]) : [];
  return {
    id: match.id,
    organization_id: match.organization_id,
    // Synthetic, display-only identity -- there is no users row behind an
    // API key. requireHumanUser() below blocks the handful of routes
    // (change-password, MFA, session management) that assume otherwise.
    email: `apikey:${match.client_name}`,
    full_name: match.client_name,
    is_active: true,
    roles: [],
    permissions: scopes,
    sessionJti: `api_key:${match.id}`,
    authMethod: "api_key",
  };
}

/**
 * Guards the handful of identity-specific self-service endpoints (own
 * password change, MFA enroll/verify/disable/status, session
 * list/revoke/logout) that assume `user.id` is a real row in `users` and
 * make no sense for a machine caller in the first place. An API key has
 * no password to change and no sessions of its own to list.
 */
export function requireHumanUser(user: AuthUser): void {
  if (user.authMethod === "api_key") {
    throw new ApiError(403, "FORBIDDEN", "API keys cannot be used for this action");
  }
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
  const ip = getClientIp(req);
  const userAgent = req.headers.get("user-agent");
  return { ip: ip === "unknown" ? null : ip, userAgent };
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
