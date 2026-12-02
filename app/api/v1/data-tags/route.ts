import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { dataTagOut, type DataTagRow } from "@/lib/server/serializers";
import { getDataSourceOr404, assertDataSourceInScope } from "@/lib/server/integration-helpers";
import { writeAuditLog } from "@/lib/server/audit";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "integration.read");
  const orgId = scopeOrgId(user);
  const url = new URL(req.url);
  const dataSourceId = url.searchParams.get("data_source_id");

  let rows: DataTagRow[];
  if (orgId && dataSourceId) {
    rows = await db.sql<DataTagRow>`
      SELECT dt.* FROM data_tags dt JOIN data_sources ds ON ds.id = dt.data_source_id
      WHERE ds.organization_id = ${orgId} AND dt.data_source_id = ${dataSourceId} AND dt.deleted_at IS NULL
      ORDER BY dt.tag_code
    `;
  } else if (orgId) {
    rows = await db.sql<DataTagRow>`
      SELECT dt.* FROM data_tags dt JOIN data_sources ds ON ds.id = dt.data_source_id
      WHERE ds.organization_id = ${orgId} AND dt.deleted_at IS NULL
      ORDER BY dt.tag_code
    `;
  } else if (dataSourceId) {
    rows = await db.sql<DataTagRow>`SELECT * FROM data_tags WHERE data_source_id = ${dataSourceId} AND deleted_at IS NULL ORDER BY tag_code`;
  } else {
    rows = await db.sql<DataTagRow>`SELECT * FROM data_tags WHERE deleted_at IS NULL ORDER BY tag_code`;
  }
  return NextResponse.json(rows.map(dataTagOut));
});

// Consolidated: this ported data_tags row carries machine_id/parameter_id
// directly rather than through a separate versioned tag_mappings table --
// see the migration's deviation notes.
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "integration.write");
  const body = (await req.json()) as {
    data_source_id?: string;
    tag_code?: string;
    tag_name?: string;
    machine_id?: string;
    parameter_id?: string;
    external_tag?: string;
    description?: string;
    data_type?: string;
    unit?: string;
    raw_unit?: string;
    scale_factor?: number;
    offset?: number;
  };
  if (!body.data_source_id || !body.tag_code || !body.tag_name || !body.data_type) {
    return errorResponse(400, "INVALID_BODY", "data_source_id, tag_code, tag_name and data_type are required");
  }

  const source = await getDataSourceOr404(body.data_source_id);
  assertDataSourceInScope(scopeOrgId(actor), source);

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO data_tags (
      id, data_source_id, tag_code, tag_name, machine_id, parameter_id, external_tag, description,
      data_type, unit, raw_unit, scale_factor, "offset", status, is_demo, created_at, updated_at, created_by, updated_by
    ) VALUES (
      ${id}, ${source.id}, ${body.tag_code}, ${body.tag_name}, ${body.machine_id ?? null}, ${body.parameter_id ?? null}, ${body.external_tag ?? null}, ${body.description ?? null},
      ${body.data_type}, ${body.unit ?? null}, ${body.raw_unit ?? null}, ${body.scale_factor ?? 1.0}, ${body.offset ?? 0.0}, 'ACTIVE', false, ${now}, ${now}, ${actor.id}, ${actor.id}
    )
  `;
  const rows = await db.sql<DataTagRow>`SELECT * FROM data_tags WHERE id = ${id}`;
  await writeAuditLog({ actorUserId: actor.id, organizationId: source.organization_id, action: "create", entityType: "data_tag", entityId: id, newValue: { tag_code: body.tag_code } });
  return NextResponse.json(dataTagOut(rows[0]), { status: 201 });
});
