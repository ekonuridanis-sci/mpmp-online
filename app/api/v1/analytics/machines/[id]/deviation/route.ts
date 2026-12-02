import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { analyticsResultOut, type AnalyticsResultRow } from "@/lib/server/serializers";
import { scopedMachineOr404, fetchPeriodAverage, fetchKpiSeries, computeBaselineFromSeries } from "@/lib/server/analytics-helpers";
import { computeDeviation } from "@/lib/server/analytics-engine";
import { resolvePeriod, PERIOD_PRESETS, type PeriodPreset } from "@/lib/server/reporting-helpers";

// Deviation = current vs. baseline (a historical-average baseline computed
// over a wider, immediately-preceding window) -- structurally distinct
// from Change (current vs. previous period) and Gap (actual vs. target).
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.run");
  const orgId = scopeOrgId(actor);
  const machine = await scopedMachineOr404(params.id, orgId);
  const body = await req.json();
  const { kpi_code, period_preset, baseline_period_preset = "LAST_90_DAYS" } = body ?? {};
  if (!kpi_code) throw new ApiError(400, "INVALID_BODY", "kpi_code is required");
  if (!PERIOD_PRESETS.includes(period_preset)) throw new ApiError(400, "INVALID_BODY", `period_preset must be one of ${PERIOD_PRESETS.join(", ")}`);
  if (!PERIOD_PRESETS.includes(baseline_period_preset)) throw new ApiError(400, "INVALID_BODY", `baseline_period_preset must be one of ${PERIOD_PRESETS.join(", ")}`);

  const { start, end } = resolvePeriod(period_preset as PeriodPreset);
  const baselineWindow = resolvePeriod(baseline_period_preset as PeriodPreset);
  const current = await fetchPeriodAverage(machine.id, kpi_code, start, end);
  const series = await fetchKpiSeries(machine.id, kpi_code, baselineWindow.start, baselineWindow.end);
  const baseline = computeBaselineFromSeries(series, "HISTORICAL_AVERAGE");

  const sufficiency = current !== null && baseline.value !== null ? baseline.sufficiency : "INSUFFICIENT";
  const payload =
    current !== null && baseline.value !== null
      ? { ...computeDeviation(current, baseline.value), current_value: current, baseline_value: baseline.value, baseline_n: baseline.n }
      : { message: baseline.message ?? "Insufficient data for the current period." };

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO analytics_results (id, machine_id, organization_id, result_type, kpi_code, period_start, period_end, data_sufficiency, payload, source_reference, computed_at, computed_by)
    VALUES (${id}, ${machine.id}, ${machine.organization_id}, 'DEVIATION', ${kpi_code}, ${start}, ${end}, ${sufficiency},
            ${JSON.stringify(payload)}, ${JSON.stringify({ baseline_period_start: baselineWindow.start, baseline_period_end: baselineWindow.end })}, ${now}, ${actor.id})
  `;
  const rows = await db.sql<AnalyticsResultRow>`SELECT * FROM analytics_results WHERE id = ${id}`;
  return NextResponse.json(analyticsResultOut(rows[0]), { status: 201 });
});
