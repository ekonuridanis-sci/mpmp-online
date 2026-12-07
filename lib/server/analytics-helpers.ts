// Analytics & Performance Optimization (batch 8) -- DB-touching helpers
// that feed the pure engine in analytics-engine.ts. See the migration
// file's header comment for the full list of disclosed deviations from
// the original STEP12 backend.
import { db } from "./db";
import { ApiError } from "./http";
import { toDateStr } from "./serializers";
import {
  fitLinearRegression,
  classifyDataSufficiency,
  type DataSufficiency,
  type RegressionResult,
} from "./analytics-engine";
import { runAll, type KpiResult } from "./calculations/boiler_v1";
import type {
  AnalyticsOpportunityRuleRow,
  AnalyticsOpportunityRow,
  AnalyticsSavingsRecordRow,
  AnalyticsOptimizationRecommendationRow,
  AnalyticsScenarioRow,
} from "./serializers";

export interface MachineLite {
  id: string;
  organization_id: string;
  machine_type_id: string;
  site_id: string;
  rated_capacity: string | null;
  code: string;
  name: string;
  is_demo: boolean;
}

export async function scopedMachineOr404(machineId: string, orgId: string | null): Promise<MachineLite> {
  const rows = await db.sql<MachineLite>`
    SELECT id, organization_id, machine_type_id, site_id, rated_capacity, code, name, is_demo FROM machines WHERE id = ${machineId} AND deleted_at IS NULL
  `;
  const m = rows[0];
  if (!m) throw new ApiError(404, "NOT_FOUND", "Machine not found");
  if (orgId !== null && m.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Machine not found");
  return m;
}

export interface KpiPoint {
  date: string;
  value: number;
}

// A real time series of a KPI's calculated value, one point per
// measurement batch, in calendar order -- the raw material every
// baseline/trend/degradation computation below works from. Never a stub:
// this is the exact same calculation_results table every dashboard/energy/
// emission/reporting route already reads, is_latest + CALCULATED only.
export async function fetchKpiSeries(machineId: string, kpiCode: string, periodStart: string, periodEnd: string): Promise<KpiPoint[]> {
  const rows = await db.sql<{ period_date: string; value: string }>`
    SELECT mb.period_date, cr.value
    FROM calculation_results cr
    JOIN measurement_batches mb ON mb.id = cr.batch_id
    WHERE cr.machine_id = ${machineId} AND cr.kpi_code = ${kpiCode} AND cr.is_latest = true
      AND cr.status = 'CALCULATED' AND mb.period_date BETWEEN ${periodStart} AND ${periodEnd}
    ORDER BY mb.period_date ASC
  `;
  // period_date is a `date` column -- the driver hands it back as a
  // Date-like object, not a string (same quirk documented next to
  // resolveTarget's effective_from comparison in targets-helpers.ts), so
  // the old `typeof === "string"` check here never matched and this
  // always returned the raw Date object unnormalized. Harmless while the
  // only two callers (fetchPeriodAverage, fetchPeerValues-adjacent code)
  // never looked at `.date`, but the new per-day efficiency-series route
  // exposes it straight to the client, where it rendered as a full ISO
  // timestamp instead of "YYYY-MM-DD". Reusing `toDateStr` (serializers.ts)
  // fixes it at the source for every current and future caller.
  return rows.map((r) => ({ date: toDateStr(r.period_date) as string, value: parseFloat(r.value) }));
}

export async function fetchPeriodAverage(machineId: string, kpiCode: string, periodStart: string, periodEnd: string): Promise<number | null> {
  const series = await fetchKpiSeries(machineId, kpiCode, periodStart, periodEnd);
  if (series.length === 0) return null;
  return series.reduce((s, p) => s + p.value, 0) / series.length;
}

// Peers = other machines of the same machine_type, in the same
// organization, excluding the machine itself -- the only peer grouping
// this ported platform's data model actually supports (no site/region
// rollup dimension exists for machines beyond organization/site/area).
export async function fetchPeerValues(machine: MachineLite, kpiCode: string, periodStart: string, periodEnd: string): Promise<number[]> {
  const peerRows = await db.sql<{ id: string }>`
    SELECT id FROM machines WHERE machine_type_id = ${machine.machine_type_id} AND organization_id = ${machine.organization_id}
      AND id != ${machine.id} AND deleted_at IS NULL
  `;
  const values: number[] = [];
  for (const p of peerRows) {
    const avg = await fetchPeriodAverage(p.id, kpiCode, periodStart, periodEnd);
    if (avg !== null) values.push(avg);
  }
  return values;
}

export interface SeriesSufficiency {
  n: number;
  spanDays: number;
  sufficiency: DataSufficiency;
}

// NOTE (disclosed simplification): the original's data-sufficiency rule
// also checks a "flagged fraction" (the share of underlying measurements
// marked suspect). This port always treats that fraction as 0 -- wiring a
// per-KPI-point flag would mean joining each batch's own measurement
// validation_status rows back through parameter_definitions per KPI, which
// this batch judged out of scope. The two criteria that matter most for a
// real analytics verdict -- how many points, and over how long a span --
// are both real.
export function seriesSufficiency(series: KpiPoint[]): SeriesSufficiency {
  const n = series.length;
  if (n === 0) return { n: 0, spanDays: 0, sufficiency: "INSUFFICIENT" };
  const first = new Date(series[0].date).getTime();
  const last = new Date(series[n - 1].date).getTime();
  const spanDays = (last - first) / 86400000;
  return { n, spanDays, sufficiency: classifyDataSufficiency(n, spanDays, 0) };
}

export interface BaselineResult {
  method: "HISTORICAL_AVERAGE" | "LINEAR_REGRESSION";
  value: number | null;
  n: number;
  sufficiency: DataSufficiency;
  message: string | null;
  regression?: RegressionResult;
}

export function computeBaselineFromSeries(series: KpiPoint[], method: "HISTORICAL_AVERAGE" | "LINEAR_REGRESSION"): BaselineResult {
  const { n, sufficiency } = seriesSufficiency(series);
  if (sufficiency === "INSUFFICIENT") {
    return { method, value: null, n, sufficiency, message: `Insufficient data for a ${method === "HISTORICAL_AVERAGE" ? "historical-average" : "linear-regression"} baseline (need >= ${4} points spanning >= 1 day).` };
  }
  if (method === "HISTORICAL_AVERAGE") {
    const value = series.reduce((s, p) => s + p.value, 0) / series.length;
    return { method, value, n, sufficiency, message: null };
  }
  const t0 = new Date(series[0].date).getTime();
  const x = series.map((p) => (new Date(p.date).getTime() - t0) / 86400000);
  const y = series.map((p) => p.value);
  const reg = fitLinearRegression(x, y);
  if (!reg.sufficient) {
    return { method, value: null, n, sufficiency: "INSUFFICIENT", message: reg.message, regression: reg };
  }
  const projected = (reg.slope as number) * x[x.length - 1] + (reg.intercept as number);
  return { method, value: projected, n, sufficiency, message: null, regression: reg };
}

// --- Scoped fetch-or-404 helpers (cross-org 404-not-403, same pattern as every prior batch) ---

export async function getOpportunityRuleOr404(id: string): Promise<AnalyticsOpportunityRuleRow> {
  const rows = await db.sql<AnalyticsOpportunityRuleRow>`SELECT * FROM analytics_opportunity_rules WHERE id = ${id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Opportunity rule not found");
  return row;
}
export function assertOpportunityRuleInScope(orgId: string | null, row: AnalyticsOpportunityRuleRow) {
  if (orgId !== null && row.organization_id !== null && row.organization_id !== orgId) {
    throw new ApiError(404, "NOT_FOUND", "Opportunity rule not found");
  }
}

export async function getOpportunityOr404(id: string): Promise<AnalyticsOpportunityRow> {
  const rows = await db.sql<AnalyticsOpportunityRow>`SELECT * FROM analytics_opportunities WHERE id = ${id}`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Opportunity not found");
  return row;
}

export async function getSavingsRecordOr404(id: string): Promise<AnalyticsSavingsRecordRow> {
  const rows = await db.sql<AnalyticsSavingsRecordRow>`SELECT * FROM analytics_savings_records WHERE id = ${id}`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Savings record not found");
  return row;
}

export async function getRecommendationOr404(id: string): Promise<AnalyticsOptimizationRecommendationRow> {
  const rows = await db.sql<AnalyticsOptimizationRecommendationRow>`SELECT * FROM analytics_optimization_recommendations WHERE id = ${id}`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Recommendation not found");
  return row;
}

export async function getScenarioOr404(id: string): Promise<AnalyticsScenarioRow> {
  const rows = await db.sql<AnalyticsScenarioRow>`SELECT * FROM analytics_scenarios WHERE id = ${id}`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Scenario not found");
  return row;
}

export function assertOrgScope(orgId: string | null, rowOrgId: string) {
  if (orgId !== null && rowOrgId !== orgId) throw new ApiError(404, "NOT_FOUND", "Not found");
}

// --- What-if scenario support: real inputs from a real batch, real engine, zero writes ---

export interface LatestBatchInputs {
  batchId: string;
  inputs: Record<string, number>;
  ratedCapacity: number | null;
}

// Reads the machine's most recently CALCULATED batch's real measurement
// inputs (same code->value extraction used by calculateBatchById in
// batch-operations.ts) -- this function only ever SELECTs, never UPDATEs
// or INSERTs, so a what-if run can never write production data by
// construction.
export async function latestBatchInputs(machine: MachineLite): Promise<LatestBatchInputs | null> {
  const batchRows = await db.sql<{ id: string }>`
    SELECT id FROM measurement_batches WHERE machine_id = ${machine.id} AND status = 'CALCULATED'
    ORDER BY period_date DESC LIMIT 1
  `;
  const batch = batchRows[0];
  if (!batch) return null;

  const pdefRows = await db.sql<{ id: string; code: string }>`
    SELECT id, code FROM parameter_definitions WHERE machine_type_id = ${machine.machine_type_id}
  `;
  const codeById = new Map(pdefRows.map((p) => [p.id, p.code]));

  const measurements = await db.sql<{ parameter_definition_id: string; value_normalized: string | null }>`
    SELECT parameter_definition_id, value_normalized FROM measurements WHERE batch_id = ${batch.id}
  `;
  const inputs: Record<string, number> = {};
  for (const m of measurements) {
    const code = codeById.get(m.parameter_definition_id);
    if (code && m.value_normalized !== null) inputs[code] = parseFloat(m.value_normalized);
  }
  const ratedCapacity = machine.rated_capacity !== null ? parseFloat(machine.rated_capacity) : null;
  return { batchId: batch.id, inputs, ratedCapacity };
}

// Runs the REAL calculation engine (lib/server/calculations/boiler_v1.ts --
// the exact function every production batch is calculated with) against a
// copy of real inputs with hypothetical overrides applied. Never touches
// measurement_batches/calculation_results -- purely in-memory.
export function runWhatIf(baseline: LatestBatchInputs, kpiCode: string, overrides: Record<string, number>): { results: KpiResult[]; target: KpiResult | undefined } {
  const hypotheticalInputs = { ...baseline.inputs, ...overrides };
  const results = runAll(hypotheticalInputs, baseline.ratedCapacity);
  const target = results.find((r) => r.kpi_code === kpiCode);
  return { results, target };
}
