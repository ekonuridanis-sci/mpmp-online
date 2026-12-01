import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { userOut, type UserRow } from "@/lib/server/serializers";

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "role.write");
  const orgId = scopeOrgId(actor);
  const rows = await db.sql<UserRow>`SELECT * FROM users WHERE id = ${params.id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "User not found");
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "User not found");

  const body = (await req.json()) as { role_names?: string[] };
  const roleNames = body.role_names ?? [];
  if (roleNames.length === 0) {
    return errorResponse(400, "INVALID_BODY", "role_names must be a non-empty array");
  }

  const roleIds = await db.sql<{ id: string; code: string }>`SELECT id, code FROM roles WHERE code = ANY(${roleNames})`;
  const foundCodes = new Set(roleIds.map((r) => r.code));
  const missing = roleNames.filter((c) => !foundCodes.has(c));
  if (missing.length > 0) {
    return errorResponse(400, "INVALID_BODY", `Unknown role code(s): ${missing.join(", ")}`);
  }

  const isSuperAdmin = actor.roles.includes("SUPER_ADMIN");
  if (!isSuperAdmin) {
    const notHeld = roleNames.filter((c) => !actor.roles.includes(c));
    if (notHeld.length > 0) {
      throw new ApiError(403, "FORBIDDEN", `Cannot assign a role you do not hold: ${notHeld.join(", ")}`);
    }
  }

  await db.sql`DELETE FROM user_roles WHERE user_id = ${row.id}`;
  for (const r of roleIds) {
    await db.sql`INSERT INTO user_roles (user_id, role_id) VALUES (${row.id}, ${r.id})`;
  }

  return NextResponse.json(userOut(row, roleIds.map((r) => r.code)));
});
