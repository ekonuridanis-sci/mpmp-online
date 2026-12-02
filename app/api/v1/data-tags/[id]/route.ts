import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { dataTagOut } from "@/lib/server/serializers";
import { getDataTagOr404, assertDataTagInScope, getDataSourceOr404 } from "@/lib/server/integration-helpers";
import { writeAuditLog } from "@/lib/server/audit";

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "integration.read");
  const row = await getDataTagOr404(params.id);
  await assertDataTagInScope(scopeOrgId(user), row);
  return NextResponse.json(dataTagOut(row));
});

export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "integration.write");
  const row = await getDataTagOr404(params.id);
  await assertDataTagInScope(scopeOrgId(actor), row);

  const body = (await req.json()) as {
    tag_name?: string;
    machine_id?: string;
    parameter_id?: string;
    description?: string;
    unit?: string;
    raw_unit?: string;
    scale_factor?: number;
    offset?: number;
    status?: string;
  };
  const now = nowIso();
  await db.sql`
    UPDATE data_tags SET
      tag_name = COALESCE(${body.tag_name ?? null}, tag_name),
      machine_id = COALESCE(${body.machine_id ?? null}, machine_id),
      parameter_id = COALESCE(${body.parameter_id ?? null}, parameter_id),
      description = COALESCE(${body.description ?? null}, description),
      unit = COALESCE(${body.unit ?? null}, unit),
      raw_unit = COALESCE(${body.raw_unit ?? null}, raw_unit),
      scale_factor = COALESCE(${body.scale_factor ?? null}, scale_factor),
      "offset" = COALESCE(${body.offset ?? null}, "offset"),
      status = COALESCE(${body.status ?? null}, status),
      updated_at = ${now},
      updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  const updated = await getDataTagOr404(row.id);
  const source = await getDataSourceOr404(row.data_source_id);
  await writeAuditLog({ actorUserId: actor.id, organizationId: source.organization_id, action: "update", entityType: "data_tag", entityId: row.id, newValue: body });
  return NextResponse.json(dataTagOut(updated));
});

export const DELETE = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "integration.delete");
  const row = await getDataTagOr404(params.id);
  await assertDataTagInScope(scopeOrgId(actor), row);

  const now = nowIso();
  await db.sql`UPDATE data_tags SET deleted_at = ${now}, status = 'INACTIVE', updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.id}`;
  const source = await getDataSourceOr404(row.data_source_id);
  await writeAuditLog({ actorUserId: actor.id, organizationId: source.organization_id, action: "delete", entityType: "data_tag", entityId: row.id });
  return new NextResponse(null, { status: 204 });
});
