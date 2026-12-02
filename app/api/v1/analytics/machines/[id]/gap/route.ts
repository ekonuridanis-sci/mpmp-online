import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { analyticsResultOut, type AnalyticsResultRow } from "@/lib/server/serializers";
import { scopedMachineOr404, fetchPeriodAverage } from "@/lib/server/analytics-helpers";
import { computeGap, kpiDirection } from "@/lib/server/analytics-engine";
import { resolvePeriod, PERIOD_PRESETS, type PeriodPreset } from "@/lib/server/reporting-helpers";
import { resolveTarget } from "@/lib/server/targets-helpers";

// Gap = actual vs. target. Originally (batch 8) this platform had no
// Targets/KPI-target module, so target_value was always a required
// caller-supplied field. Batch 9 added performance_targets, so this route
// now auto-resolves a configured target (most-specific-first) via
// resolveTarget() when target_value is omitted -- an explicit caller value
// always still wins outright, and if neither an explicit value nor a
// configured target exists, the original honest 400 is unchanged. This is
// the one deliberate cross-batch touch batch 9 makes to an already-shipped
// module; every other prior module is left alone.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.run");
  const orgId = scopeOrgId(actor);
  const machine = await scopedMachineOr404(params.id, orgId);
  const body = await req.json();
  const { kpi_code, period_preset, target_value: explicitTargetValue } = body ?? {};
  if (!kpi_code) throw new ApiError(400, "INVALID_BODY", "kpi_code is required");
  if (!PERIOD_PRESETS.includes(period_preset)) throw new ApiError(400, "INVALID_BODY", `period_preset must be one of ${PERIOD_PRESETS.join(", ")}`);

  const { start, end } = resolvePeriod(period_preset as PeriodPreset);

  let target_value: number;
  let target_source: { kind: "EXPLICIT" } | { kind: "RESOLVED"; scope_type: string; target_id: string; note: string | null };
  if (explicitTargetValue !== undefined && explicitTargetValue !== null) {
    if (typeof explicitTargetValue !== "number") throw new ApiError(400, "INVALID_BODY", "target_value must be a number");
    target_value = explicitTargetValue;
    target_source = { kind: "EXPLICIT" };
  } else {
    const resolved = await resolveTarget(machine, kpi_code, end);
    if (!resolved) {
      throw new ApiError(400, "INVALID_BODY", "target_value is required -- no configured target was found for this machine/KPI (see POST /api/v1/targets).");
    }
    target_value = Number(resolved.row.target_value);
    target_source = { kind: "RESOLVED", scope_type: resolved.row.scope_type, target_id: resolved.row.id, note: resolved.note };
  }

  const current = await fetchPeriodAverage(machine.id, kpi_code, start, end);
  const sufficiency = current !== null ? "LIMITED" : "INSUFFICIENT";
  const payload =
    current !== null
      ? { ...computeGap(current, target_value, kpiDirection(kpi_code)), current_value: current, target_value, target_source }
      : { message: "Insufficient data: no calculated batch in the selected period.", target_source };

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO analytics_results (id, machine_id, organization_id, result_type, kpi_code, period_start, period_end, data_sufficiency, payload, source_reference, computed_at, computed_by)
    VALUES (${id}, ${machine.id}, ${machine.organization_id}, 'GAP', ${kpi_code}, ${start}, ${end}, ${sufficiency},
            ${JSON.stringify(payload)}, ${JSON.stringify({ target_value, target_source })}, ${now}, ${actor.id})
  `;
  const rows = await db.sql<AnalyticsResultRow>`SELECT * FROM analytics_results WHERE id = ${id}`;
  return NextResponse.json(analyticsResultOut(rows[0]), { status: 201 });
});
