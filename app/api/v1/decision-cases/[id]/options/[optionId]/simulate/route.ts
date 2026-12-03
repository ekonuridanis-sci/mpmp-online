import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db, newId, nowIso } from "@/lib/server/db";
import { decisionSimulationOut, type DecisionSimulationRow } from "@/lib/server/serializers";
import { getCaseOr404, assertCaseInScope, getOptionOr404InCase, CASE_EDITABLE_STATUSES } from "@/lib/server/decision-helpers";
import { scopedMachineOr404, latestBatchInputs, runWhatIf } from "@/lib/server/analytics-helpers";
import { runAll } from "@/lib/server/calculations/boiler_v1";

// Simulation Integration (migration header #4): a REAL run reuses batch
// 8's own what-if engine verbatim -- the exact same baseline-lookup +
// runWhatIf() path POST /analytics/machines/{id}/what-if uses -- and
// persists a genuine analytics_scenarios row, not a duplicate calculation.
// is_estimate_only=true skips all of that and just records the option
// author's own manual estimate, honestly flagged as such.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "decision_case.manage");
  const orgId = scopeOrgId(actor);
  const decisionCase = await getCaseOr404(params.id);
  assertCaseInScope(orgId, decisionCase);
  const option = await getOptionOr404InCase(decisionCase.id, params.optionId);
  if (!CASE_EDITABLE_STATUSES.has(decisionCase.status)) {
    return errorResponse(409, "NOT_EDITABLE", `Case is ${decisionCase.status}; simulations can only be run while DRAFT or DATA_REQUESTED.`);
  }

  const body = (await req.json()) as {
    kpi_code?: string;
    overrides?: Record<string, number>;
    is_estimate_only?: boolean;
    baseline_value?: number;
    hypothetical_value?: number;
    notes?: string;
  };
  if (!body.kpi_code) return errorResponse(400, "INVALID_BODY", "kpi_code is required");

  const id = newId();
  const now = nowIso();

  if (body.is_estimate_only) {
    const baseline = body.baseline_value ?? null;
    const hypothetical = body.hypothetical_value ?? null;
    const delta = baseline !== null && hypothetical !== null ? hypothetical - baseline : null;
    await db.sql`
      INSERT INTO decision_simulations (id, option_id, analytics_scenario_id, kpi_code, is_estimate_only, baseline_value, hypothetical_value, delta, notes, created_at, created_by)
      VALUES (${id}, ${option.id}, NULL, ${body.kpi_code}, true, ${baseline}, ${hypothetical}, ${delta}, ${body.notes ?? null}, ${now}, ${actor.id})
    `;
    const rows = await db.sql<DecisionSimulationRow>`SELECT * FROM decision_simulations WHERE id = ${id}`;
    return NextResponse.json(decisionSimulationOut(rows[0]), { status: 201 });
  }

  if (!body.overrides || typeof body.overrides !== "object" || Array.isArray(body.overrides)) {
    return errorResponse(400, "INVALID_BODY", "overrides must be an object of {parameter_code: hypothetical_value} unless is_estimate_only is true");
  }
  for (const [k, v] of Object.entries(body.overrides)) {
    if (typeof v !== "number") return errorResponse(400, "INVALID_BODY", `overrides.${k} must be a number`);
  }

  const machine = await scopedMachineOr404(decisionCase.machine_id, orgId);
  const baseline = await latestBatchInputs(machine);
  if (!baseline) {
    return errorResponse(400, "NO_BASELINE_BATCH", "This machine has no calculated measurement batch to use as a what-if starting point");
  }

  const { results, target } = runWhatIf(baseline, body.kpi_code, body.overrides);
  const baselineTarget = runAll(baseline.inputs, baseline.ratedCapacity).find((r) => r.kpi_code === body.kpi_code);
  const resultStatus = !target ? "INVALID_INPUT" : target.status === "CALCULATED" ? "CALCULATED" : "INVALID_INPUT";
  const resultValue = target?.status === "CALCULATED" ? target.value : null;
  const baselineValue = baselineTarget?.status === "CALCULATED" ? baselineTarget.value : null;
  const warnings: string[] = [];
  if (target && target.status !== "CALCULATED" && target.message) warnings.push(target.message);

  const trace = {
    baseline_batch_id: baseline.batchId,
    inputs_used: { ...baseline.inputs, ...body.overrides },
    overrides_applied: body.overrides,
    baseline_value: baselineValue,
    hypothetical_value: resultValue,
    delta: baselineValue !== null && resultValue !== null ? resultValue - baselineValue : null,
    warnings,
    all_kpis: results.map((r) => ({ kpi_code: r.kpi_code, status: r.status, value: r.value, unit: r.unit })),
    decision_case_id: decisionCase.id,
    decision_option_id: option.id,
  };

  const scenarioId = newId();
  await db.sql`
    INSERT INTO analytics_scenarios (id, machine_id, organization_id, kpi_code, baseline_batch_id, overrides, result_status, result_value, trace, is_demo, created_at, created_by)
    VALUES (${scenarioId}, ${machine.id}, ${machine.organization_id}, ${body.kpi_code}, ${baseline.batchId}, ${db.sql.json(body.overrides)}, ${resultStatus}, ${resultValue}, ${db.sql.json(trace)}, ${machine.is_demo}, ${now}, ${actor.id})
  `;
  const delta = baselineValue !== null && resultValue !== null ? resultValue - baselineValue : null;
  await db.sql`
    INSERT INTO decision_simulations (id, option_id, analytics_scenario_id, kpi_code, is_estimate_only, baseline_value, hypothetical_value, delta, notes, created_at, created_by)
    VALUES (${id}, ${option.id}, ${scenarioId}, ${body.kpi_code}, false, ${baselineValue}, ${resultValue}, ${delta}, ${body.notes ?? null}, ${now}, ${actor.id})
  `;
  const rows = await db.sql<DecisionSimulationRow>`SELECT * FROM decision_simulations WHERE id = ${id}`;
  return NextResponse.json(decisionSimulationOut(rows[0]), { status: 201 });
});
