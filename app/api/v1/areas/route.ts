import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { areaOut, type AreaRow } from "@/lib/server/serializers";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "area.read");
  const orgId = scopeOrgId(user);
  const rows = orgId
    ? await db.sql<AreaRow>`
        SELECT a.* FROM areas a JOIN sites s ON s.id = a.site_id
        WHERE s.organization_id = ${orgId} AND a.deleted_at IS NULL ORDER BY a.name
      `
    : await db.sql<AreaRow>`SELECT * FROM areas WHERE deleted_at IS NULL ORDER BY name`;
  return NextResponse.json(rows.map(areaOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "area.write");
  const body = (await req.json()) as { site_id?: string; parent_id?: string; name?: string; code?: string };
  if (!body.site_id || !body.name || !body.code) {
    return errorResponse(400, "INVALID_BODY", "site_id, name and code are required");
  }

  const sites = await db.sql<{ id: string; organization_id: string }>`SELECT id, organization_id FROM sites WHERE id = ${body.site_id} AND deleted_at IS NULL`;
  const site = sites[0];
  if (!site) throw new ApiError(404, "NOT_FOUND", "Site not found");
  const orgId = scopeOrgId(actor);
  if (orgId !== null && site.organization_id !== orgId) throw new ApiError(403, "FORBIDDEN", "Cannot create an area outside your own organization");

  let parentPath = "/";
  if (body.parent_id) {
    const parents = await db.sql<{ id: string; site_id: string; path: string | null }>`SELECT id, site_id, path FROM areas WHERE id = ${body.parent_id} AND deleted_at IS NULL`;
    const parent = parents[0];
    if (!parent) return errorResponse(400, "INVALID_BODY", "Parent area not found");
    if (parent.site_id !== body.site_id) return errorResponse(400, "INVALID_BODY", "Parent area must belong to the same site");
    parentPath = parent.path ?? "/";
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO areas (id, site_id, parent_id, name, code, path, status, is_active, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${body.site_id}, ${body.parent_id ?? null}, ${body.name}, ${body.code}, ${parentPath.replace(/\/$/, "") + "/" + id + "/"}, 'ACTIVE', true, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<AreaRow>`SELECT * FROM areas WHERE id = ${id}`;
  return NextResponse.json(areaOut(rows[0]), { status: 201 });
});
