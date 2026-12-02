// Targets & KPI Performance Status (batch 9) -- DB-touching helpers. See
// the migration file's header comment for the full list of disclosed
// deviations from claude/MPMP_Dashboard_Reference.md.
import { db } from "./db";
import { ApiError } from "./http";
import type { MachineLite } from "./analytics-helpers";
import { fetchKpiSeries } from "./analytics-helpers";
import { toDateStr, type PerformanceTargetRow, type PerformanceBaselineRow } from "./serializers";

export const SCOPE_TYPES = ["MACHINE", "SITE", "MACHINE_TYPE", "ORGANIZATION"] as const;
export const DIRECTIONS = ["HIGHER_IS_BETTER", "LOWER_IS_BETTER"] as const;

export async function getTargetOr404(id: string): Promise<PerformanceTargetRow> {
  const rows = await db.sql<PerformanceTargetRow>`SELECT * FROM performance_targets WHERE id = ${id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Target not found");
  return row;
}

export function assertTargetInScope(orgId: string | null, row: PerformanceTargetRow) {
  if (orgId !== null && row.organization_id !== orgId) {
    throw new ApiError(404, "NOT_FOUND", "Target not found");
  }
}

export interface ResolvedTarget {
  row: PerformanceTargetRow;
  note: string | null;
}

// Most-specific-first resolution: machine -> site -> machine type ->
// organization, per claude/MPMP_Dashboard_Reference.md section 5. Within
// a scope tier, the most recent effective_from <= asOf wins. "When the
// only target on record takes effect after the period being viewed, it
// is applied and labelled as such rather than silently ignored" -- so if
// a tier has rows but none are yet effective, the earliest future one at
// that SAME tier is used instead, flagged with `note`, rather than
// falling through to a less specific (and possibly misleading) tier.
// Each tier is its own literal query (never a dynamically-interpolated
// column name) -- db.sql's tagged template parameterizes values, not
// identifiers, so a column name can't safely be substituted into it.
async function targetsAtTier(column: "machine_id" | "site_id" | "machine_type_id" | "organization_id", value: string, definitionCode: string): Promise<PerformanceTargetRow[]> {
  switch (column) {
    case "machine_id":
      return db.sql<PerformanceTargetRow>`
        SELECT * FROM performance_targets WHERE deleted_at IS NULL AND definition_code = ${definitionCode} AND machine_id = ${value} ORDER BY effective_from DESC
      `;
    case "site_id":
      return db.sql<PerformanceTargetRow>`
        SELECT * FROM performance_targets WHERE deleted_at IS NULL AND definition_code = ${definitionCode} AND site_id = ${value} AND machine_id IS NULL ORDER BY effective_from DESC
      `;
    case "machine_type_id":
      return db.sql<PerformanceTargetRow>`
        SELECT * FROM performance_targets WHERE deleted_at IS NULL AND definition_code = ${definitionCode} AND machine_type_id = ${value} AND machine_id IS NULL AND site_id IS NULL ORDER BY effective_from DESC
      `;
    case "organization_id":
      return db.sql<PerformanceTargetRow>`
        SELECT * FROM performance_targets WHERE deleted_at IS NULL AND definition_code = ${definitionCode} AND organization_id = ${value}
          AND machine_id IS NULL AND site_id IS NULL AND machine_type_id IS NULL ORDER BY effective_from DESC
      `;
  }
}

export async function resolveTarget(machine: MachineLite, definitionCode: string, asOf: string): Promise<ResolvedTarget | null> {
  const tiers: Array<{ column: "machine_id" | "site_id" | "machine_type_id" | "organization_id"; value: string }> = [
    { column: "machine_id", value: machine.id },
    { column: "site_id", value: machine.site_id },
    { column: "machine_type_id", value: machine.machine_type_id },
    { column: "organization_id", value: machine.organization_id },
  ];

  for (const tier of tiers) {
    const rows = await targetsAtTier(tier.column, tier.value, definitionCode);
    if (rows.length === 0) continue;
    // effective_from is a `date` column -- the driver hands it back as a
    // Date-like object, not a string (see serializers.ts::toDateStr's own
    // comment), so it must be normalized to "YYYY-MM-DD" before comparing
    // against asOf (a plain date string) or against another row's own
    // effective_from. Comparing the raw values directly is a real bug:
    // Date <= string coerces the Date to its numeric timestamp while the
    // string fails ToNumber to NaN, so the comparison is always false --
    // caught live-testing when a clearly past-dated target was still
    // reported as "takes effect ... after the period being viewed."
    const effective = rows.find((r) => (toDateStr(r.effective_from) as string) <= asOf);
    if (effective) return { row: effective, note: null };
    // Only future-dated rows exist at this tier -- apply the earliest one, labelled.
    const earliestFuture = rows.reduce((a, b) => ((toDateStr(a.effective_from) as string) < (toDateStr(b.effective_from) as string) ? a : b));
    return { row: earliestFuture, note: `This target takes effect from ${toDateStr(earliestFuture.effective_from)}, after the period being viewed.` };
  }
  return null;
}

export async function resolveBaseline(machineId: string, definitionCode: string): Promise<PerformanceBaselineRow | null> {
  const rows = await db.sql<PerformanceBaselineRow>`
    SELECT * FROM performance_baselines WHERE machine_id = ${machineId} AND definition_code = ${definitionCode}
    ORDER BY created_at DESC LIMIT 1
  `;
  return rows[0] ?? null;
}

export interface SuggestedBaseline {
  baseline_value: number;
  unit_label: string | null;
  period_start: string;
  period_end: string;
  method: "PERIOD_AVERAGE";
  sample_count: number;
}

// Suggests a baseline from real history -- PERIOD_AVERAGE only (deviation
// #10) -- WITHOUT persisting it. Reuses fetchKpiSeries verbatim (batch 8),
// never a second implementation of the same series query.
export async function suggestBaseline(
  machineId: string,
  definitionCode: string,
  periodStart: string,
  periodEnd: string,
  unitLabel: string | null
): Promise<SuggestedBaseline | null> {
  const series = await fetchKpiSeries(machineId, definitionCode, periodStart, periodEnd);
  if (series.length === 0) return null;
  const avg = series.reduce((s, p) => s + p.value, 0) / series.length;
  return { baseline_value: avg, unit_label: unitLabel, period_start: periodStart, period_end: periodEnd, method: "PERIOD_AVERAGE", sample_count: series.length };
}
