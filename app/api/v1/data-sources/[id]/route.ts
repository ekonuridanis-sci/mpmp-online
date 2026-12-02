import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { dataSourceOut } from "@/lib/server/serializers";
import { getDataSourceOr404, assertDataSourceInScope } from "@/lib/server/integration-helpers";
import { writeAuditLog } from "@/lib/server/audit";

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "integration.read");
  const row = await getDataSourceOr404(params.id);
  assertDataSourceInScope(scopeOrgId(user), row);
  return NextResponse.json(dataSourceOut(row));
});

export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "integration.write");
  const row = await getDataSourceOr404(params.id);
  assertDataSourceInScope(scopeOrgId(actor), row);

  const body = (await req.json()) as { source_name?: string; description?: string; status?: string };
  const now = nowIso();
  await db.sql`
    UPDATE data_sources SET
      source_name = COALESCE(${body.source_name ?? null}, source_name),
      description = COALESCE(${body.description ?? null}, description),
      status = COALESCE(${body.status ?? null}, status),
      updated_at = ${now},
      updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  const updated = await getDataSourceOr404(row.id);
  await writeAuditLog({ actorUserId: actor.id, organizationId: row.organization_id, action: "update", entityType: "data_source", entityId: row.id, newValue: body });
  return NextResponse.json(dataSourceOut(updated));
});

export const DELETE = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "integration.delete");
  const row = await getDataSourceOr404(params.id);
  assertDataSourceInScope(scopeOrgId(actor), row);

  const now = nowIso();
  await db.sql`UPDATE data_sources SET deleted_at = ${now}, status = 'INACTIVE', updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.id}`;
  await writeAuditLog({ actorUserId: actor.id, organizationId: row.organization_id, action: "delete", entityType: "data_source", entityId: row.id });
  return new NextResponse(null, { status: 204 });
});
