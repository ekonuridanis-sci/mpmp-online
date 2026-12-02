import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { analyticsResultOut, type AnalyticsResultRow } from "@/lib/server/serializers";
import { scopedMachineOr404, fetchPeriodAverage } from "@/lib/server/analytics-helpers";
import { computeChange } from "@/lib/server/analytics-engine";
import { resolvePeriod, PERIOD_PRESETS, type PeriodPreset } from "@/lib/server/reporting-helpers";

// Change = period-over-period: this period's average vs. the immediately
// preceding period of the SAME length. Reused verbatim as `computeChange()`
// -- never recomputed as a deviation or gap (kept structurally distinct,
// same discipline the original enforced with separate dataclasses).
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.run");
  const orgId = scopeOrgId(actor);
  const machine = await scopedMachineOr404(params.id, orgId);
  const body = await req.json();
  const { kpi_code, period_preset } = body ?? {};
  if (!kpi_code) throw new ApiError(400, "INVALID_BODY", "kpi_code is required");
  if (!PERIOD_PRESETS.includes(period_preset)) throw new ApiError(400, "INVALID_BODY", `period_preset must be one of ${PERIOD_PRESETS.join(", ")}`);

  const { start, end } = resolvePeriod(period_preset as PeriodPreset);
  const lengthDays = Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86400000) + 1;
  const prevEnd = new Date(new Date(start).getTime() - 86400000).toISOString().slice(0, 10);
  const prevStart = new Date(new Date(start).getTime() - lengthDays * 86400000).toISOString().slice(0, 10);

  const current = await fetchPeriodAverage(machine.id, kpi_code, start, end);
  const previous = await fetchPeriodAverage(machine.id, kpi_code, prevStart, prevEnd);
  const sufficiency = current !== null && previous !== null ? "LIMITED" : "INSUFFICIENT";
  const payload =
    current !== null && previous !== null
      ? { ...computeChange(previous, current), current_value: current, previous_value: previous }
      : { message: "Insufficient data: both the current and previous period need at least one calculated batch." };

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO analytics_results (id, machine_id, organization_id, result_type, kpi_code, period_start, period_end, data_sufficiency, payload, source_reference, computed_at, computed_by)
    VALUES (${id}, ${machine.id}, ${machine.organization_id}, 'CHANGE', ${kpi_code}, ${start}, ${end}, ${sufficiency},
            ${JSON.stringify(payload)}, ${JSON.stringify({ previous_period_start: prevStart, previous_period_end: prevEnd })}, ${now}, ${actor.id})
  `;
  const rows = await db.sql<AnalyticsResultRow>`SELECT * FROM analytics_results WHERE id = ${id}`;
  return NextResponse.json(analyticsResultOut(rows[0]), { status: 201 });
});
