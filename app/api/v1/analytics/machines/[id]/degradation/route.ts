import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { analyticsResultOut, type AnalyticsResultRow } from "@/lib/server/serializers";
import { scopedMachineOr404, fetchKpiSeries } from "@/lib/server/analytics-helpers";
import { fitLinearRegression, classifyTrend, kpiDirection, degradationMessage, DEGRADATION_LANGUAGE } from "@/lib/server/analytics-engine";
import { resolvePeriod, PERIOD_PRESETS, type PeriodPreset } from "@/lib/server/reporting-helpers";

// Degradation reuses Trend's own regression -- it is Trend classified as
// DEGRADING, relabeled with the locked DEGRADATION_LANGUAGE constant. The
// words "failure"/"fault"/"broken" never appear here (see
// lib/server/analytics-engine.ts -- DEGRADATION_LANGUAGE is a fixed
// string, not assembled from caller input).
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.run");
  const orgId = scopeOrgId(actor);
  const machine = await scopedMachineOr404(params.id, orgId);
  const body = await req.json();
  const { kpi_code, period_preset } = body ?? {};
  if (!kpi_code) throw new ApiError(400, "INVALID_BODY", "kpi_code is required");
  if (!PERIOD_PRESETS.includes(period_preset)) throw new ApiError(400, "INVALID_BODY", `period_preset must be one of ${PERIOD_PRESETS.join(", ")}`);

  const { start, end } = resolvePeriod(period_preset as PeriodPreset);
  const series = await fetchKpiSeries(machine.id, kpi_code, start, end);
  const t0 = series.length ? new Date(series[0].date).getTime() : 0;
  const x = series.map((p) => (new Date(p.date).getTime() - t0) / 86400000);
  const y = series.map((p) => p.value);
  const reg = fitLinearRegression(x, y);
  const direction = kpiDirection(kpi_code);
  const classification = classifyTrend(reg, direction);
  const flagged = classification === "DEGRADING";
  const sufficiency = classification === "INSUFFICIENT_DATA" ? "INSUFFICIENT" : reg.n >= 10 ? "SUFFICIENT" : "LIMITED";
  const message = flagged ? degradationMessage(reg) : `No ${DEGRADATION_LANGUAGE.toLowerCase()} detected over the analyzed period.`;

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO analytics_results (id, machine_id, organization_id, result_type, kpi_code, period_start, period_end, data_sufficiency, payload, source_reference, computed_at, computed_by)
    VALUES (${id}, ${machine.id}, ${machine.organization_id}, 'DEGRADATION', ${kpi_code}, ${start}, ${end}, ${sufficiency},
            ${JSON.stringify({ flagged, classification, slope: reg.slope, p_value: reg.pValue, n: reg.n, message })},
            ${JSON.stringify({ series_points: series.length })}, ${now}, ${actor.id})
  `;
  const rows = await db.sql<AnalyticsResultRow>`SELECT * FROM analytics_results WHERE id = ${id}`;
  return NextResponse.json(analyticsResultOut(rows[0]), { status: 201 });
});
