import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { siteOut, type SiteRow } from "@/lib/server/serializers";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "site.read");
  const orgId = scopeOrgId(user);
  const rows = orgId
    ? await db.sql<SiteRow>`SELECT * FROM sites WHERE organization_id = ${orgId} AND deleted_at IS NULL ORDER BY name`
    : await db.sql<SiteRow>`SELECT * FROM sites WHERE deleted_at IS NULL ORDER BY name`;
  return NextResponse.json(rows.map(siteOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "site.write");
  const body = (await req.json()) as { name?: string; code?: string; organization_id?: string };
  if (!body.name || !body.code) {
    return errorResponse(400, "INVALID_BODY", "name and code are required");
  }

  const isSuperAdmin = actor.roles.includes("SUPER_ADMIN");
  const orgId = scopeOrgId(actor);
  let organizationId: string;
  if (isSuperAdmin) {
    if (!body.organization_id) return errorResponse(400, "INVALID_BODY", "organization_id is required");
    organizationId = body.organization_id;
  } else {
    if (body.organization_id && body.organization_id !== orgId) {
      throw new ApiError(403, "FORBIDDEN", "Cannot create a site outside your own organization");
    }
    organizationId = orgId as string;
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO sites (id, organization_id, name, code, status, is_active, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${organizationId}, ${body.name}, ${body.code}, 'ACTIVE', true, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<SiteRow>`SELECT * FROM sites WHERE id = ${id}`;
  return NextResponse.json(siteOut(rows[0]), { status: 201 });
});
