import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { dataSourceOut, type DataSourceRow } from "@/lib/server/serializers";
import { writeAuditLog } from "@/lib/server/audit";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "integration.read");
  const orgId = scopeOrgId(user);
  const rows = orgId
    ? await db.sql<DataSourceRow>`SELECT * FROM data_sources WHERE organization_id = ${orgId} AND deleted_at IS NULL ORDER BY source_name`
    : await db.sql<DataSourceRow>`SELECT * FROM data_sources WHERE deleted_at IS NULL ORDER BY source_name`;
  return NextResponse.json(rows.map(dataSourceOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "integration.write");
  const body = (await req.json()) as {
    source_code?: string;
    source_name?: string;
    source_type?: string;
    organization_id?: string;
    site_id?: string;
    area_id?: string;
    machine_id?: string;
    description?: string;
  };
  if (!body.source_code || !body.source_name || !body.source_type) {
    return errorResponse(400, "INVALID_BODY", "source_code, source_name and source_type are required");
  }

  const isSuperAdmin = actor.roles.includes("SUPER_ADMIN");
  const orgId = scopeOrgId(actor);
  let organizationId: string;
  if (isSuperAdmin) {
    if (!body.organization_id) return errorResponse(400, "INVALID_BODY", "organization_id is required");
    organizationId = body.organization_id;
  } else {
    if (body.organization_id && body.organization_id !== orgId) {
      throw new ApiError(403, "FORBIDDEN", "Cannot create a data source outside your own organization");
    }
    organizationId = orgId as string;
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO data_sources (id, organization_id, site_id, area_id, machine_id, source_code, source_name, source_type, description, status, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${organizationId}, ${body.site_id ?? null}, ${body.area_id ?? null}, ${body.machine_id ?? null}, ${body.source_code}, ${body.source_name}, ${body.source_type}, ${body.description ?? null}, 'ACTIVE', false, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<DataSourceRow>`SELECT * FROM data_sources WHERE id = ${id}`;
  await writeAuditLog({ actorUserId: actor.id, organizationId, action: "create", entityType: "data_source", entityId: id, newValue: { source_code: body.source_code, source_type: body.source_type } });
  return NextResponse.json(dataSourceOut(rows[0]), { status: 201 });
});
