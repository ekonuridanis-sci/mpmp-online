import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { areaOut, type AreaRow } from "@/lib/server/serializers";

async function load(id: string): Promise<AreaRow> {
  const rows = await db.sql<AreaRow>`SELECT * FROM areas WHERE id = ${id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Area not found");
  return row;
}

async function assertInScope(orgId: string | null, row: AreaRow) {
  if (orgId === null) return;
  const sites = await db.sql<{ organization_id: string }>`SELECT organization_id FROM sites WHERE id = ${row.site_id}`;
  if (!sites[0] || sites[0].organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Area not found");
}

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "area.read");
  const row = await load(params.id);
  await assertInScope(scopeOrgId(user), row);
  return NextResponse.json(areaOut(row));
});

export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "area.write");
  const row = await load(params.id);
  await assertInScope(scopeOrgId(actor), row);

  const body = (await req.json()) as { name?: string; status?: string };
  const now = nowIso();
  await db.sql`
    UPDATE areas SET
      name = COALESCE(${body.name ?? null}, name),
      status = COALESCE(${body.status ?? null}, status),
      updated_at = ${now},
      updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  const updated = await load(row.id);
  return NextResponse.json(areaOut(updated));
});

export const DELETE = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "area.delete");
  const row = await load(params.id);
  await assertInScope(scopeOrgId(actor), row);

  const now = nowIso();
  await db.sql`UPDATE areas SET deleted_at = ${now}, is_active = false, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.id}`;
  return new NextResponse(null, { status: 204 });
});
