import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { historianMeasurementOut, type HistorianMeasurementRow } from "@/lib/server/serializers";
import { getMachineOr404, assertMachineInScope } from "@/lib/server/diagnostics-helpers";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "historian.view");
  const orgId = scopeOrgId(user);
  const url = new URL(req.url);
  const machineId = url.searchParams.get("machine_id");
  const parameterDefinitionId = url.searchParams.get("parameter_definition_id");
  const qualityStatus = url.searchParams.get("quality_status");
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const limit = Math.min(Number(url.searchParams.get("limit") ?? "200") || 200, 1000);

  const conditions: string[] = [];
  const params: string[] = [];
  if (orgId) { params.push(orgId); conditions.push(`organization_id = $${params.length}`); }
  if (machineId) { params.push(machineId); conditions.push(`machine_id = $${params.length}`); }
  if (parameterDefinitionId) { params.push(parameterDefinitionId); conditions.push(`parameter_definition_id = $${params.length}`); }
  if (qualityStatus) { params.push(qualityStatus); conditions.push(`quality_status = $${params.length}`); }
  if (from) { params.push(from); conditions.push(`recorded_at >= $${params.length}`); }
  if (to) { params.push(to); conditions.push(`recorded_at < $${params.length}`); }
  params.push(String(limit));

  const rows = (await db.sql.unsafe(`
    SELECT * FROM historian_measurements
    ${conditions.length > 0 ? "WHERE " + conditions.join(" AND ") : ""}
    ORDER BY recorded_at DESC
    LIMIT $${params.length}
  `, params)) as unknown as HistorianMeasurementRow[];

  return NextResponse.json(rows.map(historianMeasurementOut));
});

// The MANUAL adapter -- a direct historian entry, optionally citing a
// registered data_tag. See the migration header for why this ported
// platform has 2 adapters (MEASUREMENT + MANUAL) rather than the
// original's 3.
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "historian.manage");
  const orgId = scopeOrgId(actor);
  const body = (await req.json()) as {
    machine_id?: string; parameter_definition_id?: string; data_tag_id?: string;
    recorded_at?: string; raw_value?: number; raw_unit_id?: string;
  };
  if (!body.machine_id || !body.parameter_definition_id || !body.recorded_at) {
    return errorResponse(400, "INVALID_BODY", "machine_id, parameter_definition_id and recorded_at are required");
  }
  const machine = await getMachineOr404(body.machine_id);
  assertMachineInScope(orgId, machine);

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO historian_measurements (
      id, organization_id, machine_id, parameter_definition_id, data_tag_id,
      source_type, source_measurement_id, recorded_at, raw_value, raw_unit_id,
      quality_status, validation_checks, is_demo, created_at, updated_at, created_by, updated_by
    ) VALUES (
      ${id}, ${machine.organization_id}, ${machine.id}, ${body.parameter_definition_id}, ${body.data_tag_id ?? null},
      'MANUAL', NULL, ${body.recorded_at}, ${body.raw_value ?? null}, ${body.raw_unit_id ?? null},
      'UNDER_REVIEW', '[]'::jsonb, false, ${now}, ${now}, ${actor.id}, ${actor.id}
    )
  `;
  const rows = await db.sql<HistorianMeasurementRow>`SELECT * FROM historian_measurements WHERE id = ${id}`;
  return NextResponse.json(historianMeasurementOut(rows[0]), { status: 201 });
});
