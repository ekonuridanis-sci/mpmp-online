import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { organizationOut, type OrganizationRow } from "@/lib/server/serializers";

function assertInScope(orgId: string | null, row: OrganizationRow) {
  if (orgId !== null && row.id !== orgId) {
    throw new ApiError(404, "NOT_FOUND", "Organization not found");
  }
}

async function load(id: string): Promise<OrganizationRow> {
  const rows = await db.sql<OrganizationRow>`SELECT * FROM organizations WHERE id = ${id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Organization not found");
  return row;
}

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "organization.read");
  const row = await load(params.id);
  assertInScope(scopeOrgId(user), row);
  return NextResponse.json(organizationOut(row));
});

export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "organization.write");
  const row = await load(params.id);
  assertInScope(scopeOrgId(actor), row);

  const body = (await req.json()) as { name?: string; status?: string };
  const now = nowIso();
  await db.sql`
    UPDATE organizations SET
      name = COALESCE(${body.name ?? null}, name),
      status = COALESCE(${body.status ?? null}, status),
      updated_at = ${now},
      updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  const updated = await load(row.id);
  return NextResponse.json(organizationOut(updated));
});

export const DELETE = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "organization.delete");
  const row = await load(params.id);
  assertInScope(scopeOrgId(actor), row);

  const now = nowIso();
  await db.sql`UPDATE organizations SET deleted_at = ${now}, is_active = false, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.id}`;
  return new NextResponse(null, { status: 204 });
});
