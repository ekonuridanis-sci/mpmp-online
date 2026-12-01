import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { siteOut, type SiteRow } from "@/lib/server/serializers";

async function load(id: string): Promise<SiteRow> {
  const rows = await db.sql<SiteRow>`SELECT * FROM sites WHERE id = ${id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Site not found");
  return row;
}

function assertInScope(orgId: string | null, row: SiteRow) {
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Site not found");
}

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "site.read");
  const row = await load(params.id);
  assertInScope(scopeOrgId(user), row);
  return NextResponse.json(siteOut(row));
});

export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "site.write");
  const row = await load(params.id);
  assertInScope(scopeOrgId(actor), row);

  const body = (await req.json()) as { name?: string; status?: string };
  const now = nowIso();
  await db.sql`
    UPDATE sites SET
      name = COALESCE(${body.name ?? null}, name),
      status = COALESCE(${body.status ?? null}, status),
      updated_at = ${now},
      updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  const updated = await load(row.id);
  return NextResponse.json(siteOut(updated));
});

export const DELETE = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "site.delete");
  const row = await load(params.id);
  assertInScope(scopeOrgId(actor), row);

  const now = nowIso();
  await db.sql`UPDATE sites SET deleted_at = ${now}, is_active = false, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.id}`;
  return new NextResponse(null, { status: 204 });
});
