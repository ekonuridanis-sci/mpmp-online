import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { userOut, type UserRow } from "@/lib/server/serializers";

async function rolesOf(userId: string): Promise<string[]> {
  const rows = await db.sql<{ code: string }>`
    SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ${userId}
  `;
  return rows.map((r) => r.code);
}

function assertInScope(actor: { organization_id: string | null }, orgId: string | null, row: UserRow) {
  if (orgId !== null && row.organization_id !== orgId) {
    throw new ApiError(404, "NOT_FOUND", "User not found");
  }
}

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "user.read");
  const orgId = scopeOrgId(user);
  const rows = await db.sql<UserRow>`SELECT * FROM users WHERE id = ${params.id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "User not found");
  assertInScope(user, orgId, row);
  return NextResponse.json(userOut(row, await rolesOf(row.id)));
});

export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "user.write");
  const orgId = scopeOrgId(actor);
  const rows = await db.sql<UserRow>`SELECT * FROM users WHERE id = ${params.id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "User not found");
  assertInScope(actor, orgId, row);

  const body = (await req.json()) as { full_name?: string; is_active?: boolean; organization_id?: string };
  const isSuperAdmin = actor.roles.includes("SUPER_ADMIN");
  if (body.organization_id !== undefined && !isSuperAdmin) {
    return errorResponse(403, "FORBIDDEN", "Only a super admin can move a user to a different organization");
  }
  const newOrgId = body.organization_id !== undefined ? body.organization_id : row.organization_id;
  const now = nowIso();
  await db.sql`
    UPDATE users SET
      full_name = COALESCE(${body.full_name ?? null}, full_name),
      is_active = COALESCE(${body.is_active ?? null}, is_active),
      organization_id = ${newOrgId},
      updated_at = ${now},
      updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  const updated = await db.sql<UserRow>`SELECT * FROM users WHERE id = ${row.id}`;
  return NextResponse.json(userOut(updated[0], await rolesOf(row.id)));
});

export const DELETE = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "user.delete");
  const orgId = scopeOrgId(actor);
  const rows = await db.sql<UserRow>`SELECT * FROM users WHERE id = ${params.id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "User not found");
  assertInScope(actor, orgId, row);

  const now = nowIso();
  await db.sql`UPDATE users SET deleted_at = ${now}, is_active = false, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.id}`;
  return new NextResponse(null, { status: 204 });
});
