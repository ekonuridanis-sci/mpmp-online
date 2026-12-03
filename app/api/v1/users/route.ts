import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling, ApiError } from "@/lib/server/http";
import { userOut, type UserRow } from "@/lib/server/serializers";
import { hashPassword } from "@/lib/server/security";
import { getPasswordPolicy, validatePasswordLength, recordPasswordHistory } from "@/lib/server/password-policy";

async function rolesByUserIds(userIds: string[]): Promise<Record<string, string[]>> {
  if (userIds.length === 0) return {};
  const rows = await db.sql<{ user_id: string; code: string }>`
    SELECT ur.user_id, r.code FROM user_roles ur
    JOIN roles r ON r.id = ur.role_id
    WHERE ur.user_id = ANY(${userIds})
  `;
  const out: Record<string, string[]> = {};
  for (const row of rows) {
    (out[row.user_id] ??= []).push(row.code);
  }
  return out;
}

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "user.read");
  const orgId = scopeOrgId(user);
  const rows = orgId
    ? await db.sql<UserRow>`SELECT * FROM users WHERE organization_id = ${orgId} AND deleted_at IS NULL ORDER BY email`
    : await db.sql<UserRow>`SELECT * FROM users WHERE deleted_at IS NULL ORDER BY email`;
  const roleMap = await rolesByUserIds(rows.map((r) => r.id));
  return NextResponse.json(rows.map((r) => userOut(r, roleMap[r.id] ?? [])));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "user.write");
  const body = (await req.json()) as {
    email?: string;
    full_name?: string;
    password?: string;
    organization_id?: string;
    role_names?: string[];
  };
  if (!body.email || !body.full_name || !body.password) {
    return errorResponse(400, "INVALID_BODY", "email, full_name and password are required");
  }

  const isSuperAdmin = actor.roles.includes("SUPER_ADMIN");
  const orgId = scopeOrgId(actor);
  let organizationId: string | null;
  if (isSuperAdmin) {
    organizationId = body.organization_id ?? null;
  } else {
    if (body.organization_id && body.organization_id !== orgId) {
      throw new ApiError(403, "FORBIDDEN", "Cannot create a user outside your own organization");
    }
    organizationId = orgId;
  }

  // Password policy (batch 16): the minimum length used to be a hardcoded
  // 8 characters here; now it's the configurable policy for the
  // organization the new user is being created in (system default if
  // that org has no override, or if the user is being created with no
  // organization at all).
  const policy = await getPasswordPolicy(organizationId);
  const lengthError = validatePasswordLength(body.password, policy);
  if (lengthError) return errorResponse(400, "INVALID_BODY", lengthError);

  const roleNames = body.role_names ?? [];
  let roleIds: { id: string; code: string }[] = [];
  if (roleNames.length > 0) {
    roleIds = await db.sql<{ id: string; code: string }>`SELECT id, code FROM roles WHERE code = ANY(${roleNames})`;
    const foundCodes = new Set(roleIds.map((r) => r.code));
    const missing = roleNames.filter((c) => !foundCodes.has(c));
    if (missing.length > 0) {
      return errorResponse(400, "INVALID_BODY", `Unknown role code(s): ${missing.join(", ")}`);
    }
    if (!isSuperAdmin) {
      const notHeld = roleNames.filter((c) => !actor.roles.includes(c));
      if (notHeld.length > 0) {
        throw new ApiError(403, "FORBIDDEN", `Cannot assign a role you do not hold: ${notHeld.join(", ")}`);
      }
    }
  }

  const existing = await db.sql<{ id: string }>`SELECT id FROM users WHERE email = ${body.email} AND deleted_at IS NULL`;
  if (existing.length > 0) {
    return errorResponse(409, "ALREADY_EXISTS", "A user with this email already exists");
  }

  const id = newId();
  const now = nowIso();
  const passwordHash = await hashPassword(body.password);
  await db.sql`
    INSERT INTO users (id, organization_id, email, full_name, password_hash, status, failed_login_count, is_active, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${organizationId}, ${body.email}, ${body.full_name}, ${passwordHash}, 'ACTIVE', 0, true, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  await recordPasswordHistory(id, passwordHash);
  for (const r of roleIds) {
    await db.sql`INSERT INTO user_roles (user_id, role_id) VALUES (${id}, ${r.id})`;
  }

  const rows = await db.sql<UserRow>`SELECT * FROM users WHERE id = ${id}`;
  return NextResponse.json(userOut(rows[0], roleIds.map((r) => r.code)), { status: 201 });
});
