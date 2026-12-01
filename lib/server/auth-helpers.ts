import { db } from "./db";
import { decodeToken } from "./security";
import { ApiError } from "./http";

export interface AuthUser {
  id: string;
  organization_id: string | null;
  email: string;
  full_name: string;
  is_active: boolean;
  roles: string[];
  permissions: string[];
}

export async function loadUserById(userId: string): Promise<AuthUser | null> {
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
  let payload: { sub: string };
  try {
    payload = (await decodeToken(token)) as { sub: string };
  } catch {
    throw new ApiError(401, "INVALID_TOKEN", "Invalid or expired token");
  }

  const user = await loadUserById(payload.sub);
  if (!user) {
    throw new ApiError(401, "UNAUTHENTICATED", "User not found or inactive");
  }
  return user;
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
