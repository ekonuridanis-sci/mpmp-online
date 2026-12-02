import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { analyticsResultOut, type AnalyticsResultRow } from "@/lib/server/serializers";
import { scopedMachineOr404, fetchKpiSeries, computeBaselineFromSeries } from "@/lib/server/analytics-helpers";
import { resolvePeriod, PERIOD_PRESETS, type PeriodPreset } from "@/lib/server/reporting-helpers";

const METHODS = ["HISTORICAL_AVERAGE", "LINEAR_REGRESSION"] as const;

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.run");
  const orgId = scopeOrgId(actor);
  const machine = await scopedMachineOr404(params.id, orgId);
  const body = await req.json();
  const { kpi_code, period_preset, method = "HISTORICAL_AVERAGE" } = body ?? {};
  if (!kpi_code) throw new ApiError(400, "INVALID_BODY", "kpi_code is required");
  if (!PERIOD_PRESETS.includes(period_preset)) throw new ApiError(400, "INVALID_BODY", `period_preset must be one of ${PERIOD_PRESETS.join(", ")}`);
  if (!METHODS.includes(method)) throw new ApiError(400, "INVALID_BODY", `method must be one of ${METHODS.join(", ")}`);

  const { start, end } = resolvePeriod(period_preset as PeriodPreset);
  const series = await fetchKpiSeries(machine.id, kpi_code, start, end);
  const baseline = computeBaselineFromSeries(series, method);

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO analytics_results (id, machine_id, organization_id, result_type, kpi_code, period_start, period_end, data_sufficiency, payload, source_reference, computed_at, computed_by)
    VALUES (${id}, ${machine.id}, ${machine.organization_id}, 'BASELINE', ${kpi_code}, ${start}, ${end}, ${baseline.sufficiency},
            ${JSON.stringify({ method: baseline.method, value: baseline.value, n: baseline.n, message: baseline.message, regression: baseline.regression ?? null })},
            ${JSON.stringify({ series_points: series.length })}, ${now}, ${actor.id})
  `;
  const rows = await db.sql<AnalyticsResultRow>`SELECT * FROM analytics_results WHERE id = ${id}`;
  return NextResponse.json(analyticsResultOut(rows[0]), { status: 201 });
});
