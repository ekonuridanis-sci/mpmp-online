import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { analyticsResultOut, type AnalyticsResultRow } from "@/lib/server/serializers";
import { scopedMachineOr404, fetchPeriodAverage, fetchPeerValues } from "@/lib/server/analytics-helpers";
import { computeBenchmark, kpiDirection } from "@/lib/server/analytics-engine";
import { resolvePeriod, PERIOD_PRESETS, type PeriodPreset } from "@/lib/server/reporting-helpers";

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.run");
  const orgId = scopeOrgId(actor);
  const machine = await scopedMachineOr404(params.id, orgId);
  const body = await req.json();
  const { kpi_code, period_preset } = body ?? {};
  if (!kpi_code) throw new ApiError(400, "INVALID_BODY", "kpi_code is required");
  if (!PERIOD_PRESETS.includes(period_preset)) throw new ApiError(400, "INVALID_BODY", `period_preset must be one of ${PERIOD_PRESETS.join(", ")}`);

  const { start, end } = resolvePeriod(period_preset as PeriodPreset);
  const current = await fetchPeriodAverage(machine.id, kpi_code, start, end);
  const peerValues = await fetchPeerValues(machine, kpi_code, start, end);
  const benchmark = current !== null ? computeBenchmark(current, peerValues, kpiDirection(kpi_code)) : null;
  const sufficiency = benchmark?.status === "COMPARABLE" ? "SUFFICIENT" : "INSUFFICIENT";
  const payload = benchmark
    ? { ...benchmark, current_value: current }
    : { status: "NOT_COMPARABLE", message: "Insufficient data: no calculated batch for this machine in the selected period." };

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO analytics_results (id, machine_id, organization_id, result_type, kpi_code, period_start, period_end, data_sufficiency, payload, source_reference, computed_at, computed_by)
    VALUES (${id}, ${machine.id}, ${machine.organization_id}, 'BENCHMARK', ${kpi_code}, ${start}, ${end}, ${sufficiency},
            ${JSON.stringify(payload)}, ${JSON.stringify({ peer_count: peerValues.length })}, ${now}, ${actor.id})
  `;
  const rows = await db.sql<AnalyticsResultRow>`SELECT * FROM analytics_results WHERE id = ${id}`;
  return NextResponse.json(analyticsResultOut(rows[0]), { status: 201 });
});
