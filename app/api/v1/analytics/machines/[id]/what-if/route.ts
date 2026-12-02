import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { analyticsScenarioOut, type AnalyticsScenarioRow } from "@/lib/server/serializers";
import { scopedMachineOr404, latestBatchInputs, runWhatIf } from "@/lib/server/analytics-helpers";
import { runAll } from "@/lib/server/calculations/boiler_v1";

export const GET = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.view");
  const orgId = scopeOrgId(actor);
  const machine = await scopedMachineOr404(params.id, orgId);
  const rows = await db.sql<AnalyticsScenarioRow>`SELECT * FROM analytics_scenarios WHERE machine_id = ${machine.id} ORDER BY created_at DESC LIMIT 50`;
  return NextResponse.json(rows.map(analyticsScenarioOut));
});

// Read-only against production data by construction: this route only ever
// SELECTs the machine's latest real batch inputs (latestBatchInputs --
// itself a pure SELECT) and runs them, with the caller's hypothetical
// overrides applied, through the exact same real calculation engine every
// production batch uses (lib/server/calculations/boiler_v1.ts::runAll()).
// It never imports or calls any INSERT/UPDATE path for measurement_batches
// or calculation_results. An unrealistic override (e.g. a fuel cut so
// large it implies >120% efficiency) is refused by that SAME engine's own
// existing INVALID_INPUT ceiling -- no separate plausibility check was
// built or is needed here.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.run");
  const orgId = scopeOrgId(actor);
  const machine = await scopedMachineOr404(params.id, orgId);
  const body = await req.json();
  const { kpi_code, overrides } = body ?? {};
  if (!kpi_code) throw new ApiError(400, "INVALID_BODY", "kpi_code is required");
  if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) {
    throw new ApiError(400, "INVALID_BODY", "overrides must be an object of {parameter_code: hypothetical_value}");
  }
  for (const [k, v] of Object.entries(overrides)) {
    if (typeof v !== "number") throw new ApiError(400, "INVALID_BODY", `overrides.${k} must be a number`);
  }

  const baseline = await latestBatchInputs(machine);
  if (!baseline) {
    throw new ApiError(400, "NO_BASELINE_BATCH", "This machine has no calculated measurement batch to use as a what-if starting point");
  }

  const { results, target } = runWhatIf(baseline, kpi_code, overrides as Record<string, number>);
  const baselineTarget = runAll(baseline.inputs, baseline.ratedCapacity).find((r) => r.kpi_code === kpi_code);

  const resultStatus = !target ? "INVALID_INPUT" : target.status === "CALCULATED" ? "CALCULATED" : "INVALID_INPUT";
  const resultValue = target?.status === "CALCULATED" ? target.value : null;
  const warnings: string[] = [];
  if (target && target.status !== "CALCULATED" && target.message) warnings.push(target.message);

  const trace = {
    baseline_batch_id: baseline.batchId,
    inputs_used: { ...baseline.inputs, ...overrides },
    overrides_applied: overrides,
    baseline_value: baselineTarget?.status === "CALCULATED" ? baselineTarget.value : null,
    hypothetical_value: resultValue,
    delta: baselineTarget?.status === "CALCULATED" && resultValue !== null ? resultValue - (baselineTarget.value as number) : null,
    warnings,
    all_kpis: results.map((r) => ({ kpi_code: r.kpi_code, status: r.status, value: r.value, unit: r.unit })),
  };

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO analytics_scenarios (id, machine_id, organization_id, kpi_code, baseline_batch_id, overrides, result_status, result_value, trace, is_demo, created_at, created_by)
    VALUES (${id}, ${machine.id}, ${machine.organization_id}, ${kpi_code}, ${baseline.batchId}, ${JSON.stringify(overrides)}, ${resultStatus}, ${resultValue}, ${JSON.stringify(trace)}, ${machine.is_demo}, ${now}, ${actor.id})
  `;
  const rows = await db.sql<AnalyticsScenarioRow>`SELECT * FROM analytics_scenarios WHERE id = ${id}`;
  return NextResponse.json(analyticsScenarioOut(rows[0]), { status: 201 });
});
