import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { performanceBaselineOut, type PerformanceBaselineRow } from "@/lib/server/serializers";
import { scopedMachineOr404 } from "@/lib/server/analytics-helpers";

// Baselines are immutable once created (migration header deviation #6):
// GET lists history for a machine+KPI, most recent first (the current one
// is simply rows[0]); POST always INSERTs a new row, never UPDATEs one.
export const GET = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "machine.read");
  const orgId = scopeOrgId(actor);
  const url = new URL(req.url);
  const machineId = url.searchParams.get("machine_id");
  const definitionCode = url.searchParams.get("definition_code");
  if (!machineId) return errorResponse(400, "INVALID_BODY", "machine_id is required");

  await scopedMachineOr404(machineId, orgId);
  const rows = await db.sql<PerformanceBaselineRow>`
    SELECT * FROM performance_baselines WHERE machine_id = ${machineId}
      AND (${definitionCode}::text IS NULL OR definition_code = ${definitionCode})
    ORDER BY created_at DESC
  `;
  return NextResponse.json(rows.map(performanceBaselineOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "machine.write");
  const orgId = scopeOrgId(actor);
  const body = (await req.json()) as {
    machine_id?: string;
    definition_code?: string;
    baseline_value?: number;
    unit_label?: string;
    period_start?: string;
    period_end?: string;
    method?: string;
    sample_count?: number;
  };
  if (
    !body.machine_id ||
    !body.definition_code ||
    body.baseline_value === undefined ||
    !body.period_start ||
    !body.period_end ||
    body.sample_count === undefined
  ) {
    return errorResponse(400, "INVALID_BODY", "machine_id, definition_code, baseline_value, period_start, period_end and sample_count are required");
  }
  const machine = await scopedMachineOr404(body.machine_id, orgId);

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO performance_baselines (
      id, machine_id, organization_id, definition_code, baseline_value, unit_label,
      period_start, period_end, method, sample_count, is_demo, created_at, created_by
    ) VALUES (
      ${id}, ${machine.id}, ${machine.organization_id}, ${body.definition_code}, ${body.baseline_value}, ${body.unit_label ?? null},
      ${body.period_start}, ${body.period_end}, ${body.method ?? "PERIOD_AVERAGE"}, ${body.sample_count}, false, ${now}, ${actor.id}
    )
  `;
  const rows = await db.sql<PerformanceBaselineRow>`SELECT * FROM performance_baselines WHERE id = ${id}`;
  return NextResponse.json(performanceBaselineOut(rows[0]), { status: 201 });
});
