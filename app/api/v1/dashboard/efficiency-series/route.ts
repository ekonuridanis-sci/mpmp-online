// Permanent Efficiency Dashboard (batch 20) -- real per-day KPI status for
// a single machine's BOILER_DIRECT_EFFICIENCY series, built entirely from
// existing, already-tested pieces: fetchKpiSeries (analytics-helpers.ts)
// for the real calculation_results values, resolveTarget (targets-helpers.ts)
// for the same most-specific-first target resolution used by
// /api/v1/targets/status, and computeKpiStatus (targets-engine.ts) applied
// per-day instead of to a single period average. No new formula, no
// recomputation -- same "never recompute, only retrieve" rule the rest of
// this reporting surface follows.
import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { performanceTargetOut } from "@/lib/server/serializers";
import { scopedMachineOr404, fetchKpiSeries } from "@/lib/server/analytics-helpers";
import { resolveTarget } from "@/lib/server/targets-helpers";
import { computeKpiStatus, type KpiDirection, type KpiStatus } from "@/lib/server/targets-engine";
import { resolvePeriod, PERIOD_PRESETS, type PeriodPreset } from "@/lib/server/reporting-helpers";

const KPI_CODE = "BOILER_DIRECT_EFFICIENCY";

export const GET = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "dashboard.read");
  const orgId = scopeOrgId(actor);
  const url = new URL(req.url);
  const machineId = url.searchParams.get("machine_id");
  const periodPreset = url.searchParams.get("period_preset") ?? "LAST_30_DAYS";

  if (!machineId) return errorResponse(400, "INVALID_BODY", "machine_id is required");
  if (!(PERIOD_PRESETS as readonly string[]).includes(periodPreset)) {
    return errorResponse(400, "INVALID_BODY", `period_preset must be one of ${PERIOD_PRESETS.join(", ")}`);
  }

  const machine = await scopedMachineOr404(machineId, orgId);
  const { start, end } = resolvePeriod(periodPreset as PeriodPreset);

  const series = await fetchKpiSeries(machineId, KPI_CODE, start, end);
  const resolved = await resolveTarget(machine, KPI_CODE, end);
  const target = resolved?.row ?? null;
  const bands = target
    ? {
        excellentDeviation: Number(target.excellent_deviation_pct),
        warningDeviation: Number(target.warning_deviation_pct),
        criticalDeviation: Number(target.critical_deviation_pct),
      }
    : null;
  const direction = (target?.direction as KpiDirection | undefined) ?? "HIGHER_IS_BETTER";
  const targetValue = target ? Number(target.target_value) : null;

  const seriesWithStatus = series.map((point) => ({
    date: point.date,
    value: point.value,
    status: computeKpiStatus(point.value, targetValue, direction, bands),
  }));

  const countsByStatus: Record<KpiStatus, number> = {
    EXCELLENT: 0,
    GOOD: 0,
    NORMAL: 0,
    WARNING: 0,
    CRITICAL: 0,
    NO_TARGET: 0,
    NO_DATA: 0,
  };
  for (const p of seriesWithStatus) countsByStatus[p.status] += 1;

  return NextResponse.json({
    machine: { id: machine.id, code: machine.code, name: machine.name },
    kpi_code: KPI_CODE,
    period: { preset: periodPreset, start, end },
    target: target ? performanceTargetOut(target) : null,
    target_note: resolved?.note ?? null,
    series: seriesWithStatus,
    counts_by_status: countsByStatus,
  });
});
