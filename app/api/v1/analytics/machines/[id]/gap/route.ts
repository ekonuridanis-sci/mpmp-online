import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { analyticsResultOut, type AnalyticsResultRow } from "@/lib/server/serializers";
import { scopedMachineOr404, fetchPeriodAverage } from "@/lib/server/analytics-helpers";
import { computeGap, kpiDirection } from "@/lib/server/analytics-engine";
import { resolvePeriod, PERIOD_PRESETS, type PeriodPreset } from "@/lib/server/reporting-helpers";

// Gap = actual vs. a real target value the caller supplies. This ported
// platform never built a Targets/KPI-target module (still on the deferred
// list), so there is no silent fallback target here -- target_value is a
// required field, and a request without one gets an honest 400, never a
// fabricated target.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.run");
  const orgId = scopeOrgId(actor);
  const machine = await scopedMachineOr404(params.id, orgId);
  const body = await req.json();
  const { kpi_code, period_preset, target_value } = body ?? {};
  if (!kpi_code) throw new ApiError(400, "INVALID_BODY", "kpi_code is required");
  if (!PERIOD_PRESETS.includes(period_preset)) throw new ApiError(400, "INVALID_BODY", `period_preset must be one of ${PERIOD_PRESETS.join(", ")}`);
  if (target_value === undefined || target_value === null || typeof target_value !== "number") {
    throw new ApiError(400, "INVALID_BODY", "target_value is required -- this platform has no ported Targets module to supply one automatically.");
  }

  const { start, end } = resolvePeriod(period_preset as PeriodPreset);
  const current = await fetchPeriodAverage(machine.id, kpi_code, start, end);
  const sufficiency = current !== null ? "LIMITED" : "INSUFFICIENT";
  const payload =
    current !== null
      ? { ...computeGap(current, target_value, kpiDirection(kpi_code)), current_value: current, target_value }
      : { message: "Insufficient data: no calculated batch in the selected period." };

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO analytics_results (id, machine_id, organization_id, result_type, kpi_code, period_start, period_end, data_sufficiency, payload, source_reference, computed_at, computed_by)
    VALUES (${id}, ${machine.id}, ${machine.organization_id}, 'GAP', ${kpi_code}, ${start}, ${end}, ${sufficiency},
            ${JSON.stringify(payload)}, ${JSON.stringify({ target_value })}, ${now}, ${actor.id})
  `;
  const rows = await db.sql<AnalyticsResultRow>`SELECT * FROM analytics_results WHERE id = ${id}`;
  return NextResponse.json(analyticsResultOut(rows[0]), { status: 201 });
});
