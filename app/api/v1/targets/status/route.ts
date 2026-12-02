import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { performanceTargetOut, performanceBaselineOut } from "@/lib/server/serializers";
import { scopedMachineOr404, fetchPeriodAverage } from "@/lib/server/analytics-helpers";
import { resolveTarget, resolveBaseline } from "@/lib/server/targets-helpers";
import { computeKpiStatus, computeVariance, type KpiDirection } from "@/lib/server/targets-engine";
import { resolvePeriod, PERIOD_PRESETS, type PeriodPreset } from "@/lib/server/reporting-helpers";

// The full "KPI entry" card: actual (real period average, never
// recomputed from a formula -- read straight from calculation_results via
// fetchPeriodAverage, the same helper batch 8's analytics cards use),
// resolved target (most-specific-first), status classification, variance,
// and the separate locked reference baseline, if one exists. Mirrors the
// JSON shape in claude/MPMP_Dashboard_API_Reference.md's "KPI entry"
// example as closely as this port's actual data model allows.
export const GET = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "machine.read");
  const orgId = scopeOrgId(actor);
  const url = new URL(req.url);
  const machineId = url.searchParams.get("machine_id");
  const definitionCode = url.searchParams.get("definition_code");
  const periodPreset = url.searchParams.get("period_preset") ?? "LAST_30_DAYS";
  if (!machineId || !definitionCode) return errorResponse(400, "INVALID_BODY", "machine_id and definition_code are required");
  if (!(PERIOD_PRESETS as readonly string[]).includes(periodPreset)) {
    return errorResponse(400, "INVALID_BODY", `period_preset must be one of ${PERIOD_PRESETS.join(", ")}`);
  }

  const machine = await scopedMachineOr404(machineId, orgId);
  const { start, end } = resolvePeriod(periodPreset as PeriodPreset);
  const actual = await fetchPeriodAverage(machineId, definitionCode, start, end);

  const resolved = await resolveTarget(machine, definitionCode, end);
  const target = resolved?.row ?? null;
  const bands = target
    ? {
        excellentDeviation: Number(target.excellent_deviation_pct),
        warningDeviation: Number(target.warning_deviation_pct),
        criticalDeviation: Number(target.critical_deviation_pct),
      }
    : null;
  const direction = (target?.direction as KpiDirection | undefined) ?? "HIGHER_IS_BETTER";
  const status = computeKpiStatus(actual, target ? Number(target.target_value) : null, direction, bands);
  const variance = actual !== null && target !== null ? computeVariance(actual, Number(target.target_value), target.unit_label) : null;

  const baseline = await resolveBaseline(machineId, definitionCode);
  const baselineVarianceAbsolute = actual !== null && baseline !== null ? actual - Number(baseline.baseline_value) : null;

  return NextResponse.json({
    machine_id: machineId,
    definition_code: definitionCode,
    period: { preset: periodPreset, start, end },
    actual,
    target: target ? performanceTargetOut(target) : null,
    target_note: resolved?.note ?? null,
    status,
    variance,
    baseline: baseline ? performanceBaselineOut(baseline) : null,
    baseline_variance_absolute: baselineVarianceAbsolute,
  });
});
