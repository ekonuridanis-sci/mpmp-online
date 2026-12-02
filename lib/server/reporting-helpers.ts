// Reporting Automation (batch 7) -- dataset builders and period-preset
// resolution. See the migration file's header comment for the full list
// of disclosed deviations from the original STEP10 backend.
//
// Every number below is a REAL query against this platform's own tables
// (calculation_results/measurement_batches for performance+energy+emission,
// alerts, diagnostic_results, maintenance_requests/work_orders) -- never a
// recomputation of a formula (same "never recompute, only retrieve" rule
// the original's own providers.py docstring establishes) and never a
// stubbed/fake number.
import { db } from "./db";
import { ApiError } from "./http";
import type { ReportArchiveRow } from "./serializers";

export async function getReportArchiveOr404(id: string): Promise<ReportArchiveRow> {
  const rows = await db.sql<ReportArchiveRow>`SELECT * FROM report_archives WHERE id = ${id}`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Report not found");
  return row;
}

export function assertReportArchiveInScope(orgId: string | null, row: ReportArchiveRow) {
  if (orgId !== null && row.organization_id !== null && row.organization_id !== orgId) {
    throw new ApiError(404, "NOT_FOUND", "Report not found");
  }
}

export const REPORT_TYPES = ["PERFORMANCE", "ENERGY", "EMISSION", "ALERT", "DIAGNOSTIC", "MAINTENANCE"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const SCOPE_TYPES = ["ORGANIZATION", "MACHINE"] as const;
export type ScopeType = (typeof SCOPE_TYPES)[number];

export const PERIOD_PRESETS = ["LAST_7_DAYS", "LAST_30_DAYS", "LAST_90_DAYS", "MONTH_TO_DATE", "QUARTER_TO_DATE", "YEAR_TO_DATE"] as const;
export type PeriodPreset = (typeof PERIOD_PRESETS)[number];

export const REPORT_FORMATS = ["XLSX", "CSV", "JSON"] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

export const SCHEDULE_FREQUENCIES = ["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"] as const;
export type ScheduleFrequency = (typeof SCHEDULE_FREQUENCIES)[number];

function toDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Real calendar-aware date math -- no fake/stub period here. `end` is always today. */
export function resolvePeriod(preset: PeriodPreset, now: Date = new Date()): { start: string; end: string } {
  const end = toDateOnly(now);
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  switch (preset) {
    case "LAST_7_DAYS":
      d.setUTCDate(d.getUTCDate() - 6);
      return { start: toDateOnly(d), end };
    case "LAST_30_DAYS":
      d.setUTCDate(d.getUTCDate() - 29);
      return { start: toDateOnly(d), end };
    case "LAST_90_DAYS":
      d.setUTCDate(d.getUTCDate() - 89);
      return { start: toDateOnly(d), end };
    case "MONTH_TO_DATE":
      return { start: toDateOnly(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1))), end };
    case "QUARTER_TO_DATE": {
      const qStartMonth = Math.floor(d.getUTCMonth() / 3) * 3;
      return { start: toDateOnly(new Date(Date.UTC(d.getUTCFullYear(), qStartMonth, 1))), end };
    }
    case "YEAR_TO_DATE":
      return { start: toDateOnly(new Date(Date.UTC(d.getUTCFullYear(), 0, 1))), end };
    default:
      throw new ApiError(400, "INVALID_BODY", `Unknown period_preset: ${preset}`);
  }
}

/** Mirrors the original's compute_next_run() -- pure, real calendar math, no DB access. */
export function computeNextRun(frequency: ScheduleFrequency, fromTime: Date): Date {
  const d = new Date(fromTime);
  switch (frequency) {
    case "DAILY":
      d.setUTCDate(d.getUTCDate() + 1);
      return d;
    case "WEEKLY":
      d.setUTCDate(d.getUTCDate() + 7);
      return d;
    case "MONTHLY":
      d.setUTCMonth(d.getUTCMonth() + 1);
      return d;
    case "QUARTERLY":
      d.setUTCMonth(d.getUTCMonth() + 3);
      return d;
    case "YEARLY":
      d.setUTCFullYear(d.getUTCFullYear() + 1);
      return d;
    default:
      throw new ApiError(400, "INVALID_BODY", `Unknown frequency: ${frequency}`);
  }
}

export interface ReportScope {
  scopeType: ScopeType;
  organizationId: string | null; // null only possible for SUPER_ADMIN + ORGANIZATION scope with no org filter
  machineId: string | null;
}

interface MachineLite {
  id: string;
  code: string;
  name: string;
  organization_id: string;
}

async function scopedMachines(scope: ReportScope): Promise<MachineLite[]> {
  if (scope.scopeType === "MACHINE") {
    if (!scope.machineId) throw new ApiError(400, "INVALID_BODY", "machine_id is required when scope_type is MACHINE");
    const rows = await db.sql<MachineLite>`SELECT id, code, name, organization_id FROM machines WHERE id = ${scope.machineId} AND deleted_at IS NULL`;
    if (!rows[0]) throw new ApiError(404, "NOT_FOUND", "Machine not found");
    if (scope.organizationId !== null && rows[0].organization_id !== scope.organizationId) {
      throw new ApiError(404, "NOT_FOUND", "Machine not found");
    }
    return rows;
  }
  return scope.organizationId
    ? await db.sql<MachineLite>`SELECT id, code, name, organization_id FROM machines WHERE organization_id = ${scope.organizationId} AND deleted_at IS NULL ORDER BY code`
    : await db.sql<MachineLite>`SELECT id, code, name, organization_id FROM machines WHERE deleted_at IS NULL ORDER BY code`;
}

export interface ReportContent {
  summary: Record<string, string | number | boolean | null>;
  rows: Record<string, string | number | null>[];
}

async function kpiAggregateByMachine(
  machineIds: string[],
  kpiCode: string,
  periodStart: string,
  periodEnd: string,
  agg: "avg" | "sum"
): Promise<Map<string, { value: number | null; batchCount: number }>> {
  const out = new Map<string, { value: number | null; batchCount: number }>();
  if (machineIds.length === 0) return out;
  const rows = await db.sql<{ machine_id: string; value: string | null }>`
    SELECT cr.machine_id, cr.value
    FROM calculation_results cr
    JOIN measurement_batches mb ON mb.id = cr.batch_id
    WHERE cr.machine_id = ANY(${machineIds}) AND cr.kpi_code = ${kpiCode} AND cr.is_latest = true
      AND cr.status = 'CALCULATED' AND mb.period_date BETWEEN ${periodStart} AND ${periodEnd}
  `;
  const byMachine = new Map<string, number[]>();
  for (const r of rows) {
    if (r.value === null) continue;
    const arr = byMachine.get(r.machine_id) ?? [];
    arr.push(parseFloat(r.value));
    byMachine.set(r.machine_id, arr);
  }
  for (const id of machineIds) {
    const values = byMachine.get(id) ?? [];
    if (values.length === 0) {
      out.set(id, { value: null, batchCount: 0 });
      continue;
    }
    const value = agg === "avg" ? values.reduce((a, b) => a + b, 0) / values.length : values.reduce((a, b) => a + b, 0);
    out.set(id, { value, batchCount: values.length });
  }
  return out;
}

async function buildPerformance(scope: ReportScope, periodStart: string, periodEnd: string): Promise<ReportContent> {
  const machines = await scopedMachines(scope);
  const agg = await kpiAggregateByMachine(machines.map((m) => m.id), "BOILER_DIRECT_EFFICIENCY", periodStart, periodEnd, "avg");
  const rows = machines.map((m) => {
    const a = agg.get(m.id) ?? { value: null, batchCount: 0 };
    return { machine_code: m.code, machine_name: m.name, average_efficiency_pct: a.value !== null ? Number(a.value.toFixed(2)) : null, batch_count: a.batchCount };
  });
  const withValue = rows.filter((r) => r.average_efficiency_pct !== null);
  const overall = withValue.length > 0 ? withValue.reduce((a, b) => a + (b.average_efficiency_pct as number), 0) / withValue.length : null;
  return {
    summary: { machine_count: machines.length, machines_with_data: withValue.length, average_efficiency_pct: overall !== null ? Number(overall.toFixed(2)) : null },
    rows,
  };
}

async function buildEnergy(scope: ReportScope, periodStart: string, periodEnd: string): Promise<ReportContent> {
  const machines = await scopedMachines(scope);
  const agg = await kpiAggregateByMachine(machines.map((m) => m.id), "BOILER_FUEL_ENERGY_INPUT", periodStart, periodEnd, "sum");
  const rows = machines.map((m) => {
    const a = agg.get(m.id) ?? { value: null, batchCount: 0 };
    return { machine_code: m.code, machine_name: m.name, fuel_energy_input_gj: a.value !== null ? Number(a.value.toFixed(2)) : null, batch_count: a.batchCount };
  });
  const total = rows.reduce((sum, r) => sum + (r.fuel_energy_input_gj ?? 0), 0);
  return { summary: { machine_count: machines.length, total_fuel_energy_input_gj: Number(total.toFixed(2)) }, rows };
}

async function buildEmission(scope: ReportScope, periodStart: string, periodEnd: string): Promise<ReportContent> {
  const machines = await scopedMachines(scope);
  const agg = await kpiAggregateByMachine(machines.map((m) => m.id), "EMISSION_CO2E", periodStart, periodEnd, "sum");
  const rows = machines.map((m) => {
    const a = agg.get(m.id) ?? { value: null, batchCount: 0 };
    return { machine_code: m.code, machine_name: m.name, co2e_kg: a.value !== null ? Number(a.value.toFixed(2)) : null, batch_count: a.batchCount };
  });
  const total = rows.reduce((sum, r) => sum + (r.co2e_kg ?? 0), 0);
  return { summary: { machine_count: machines.length, total_co2e_kg: Number(total.toFixed(2)) }, rows };
}

const ALERT_ROW_CAP = 500;

async function buildAlert(scope: ReportScope, periodStart: string, periodEnd: string): Promise<ReportContent> {
  const machineFilter = scope.scopeType === "MACHINE" ? scope.machineId : null;
  const orgFilter = scope.organizationId;
  const rows = await db.sql<{
    machine_code: string;
    rule_name: string;
    severity: string;
    status: string;
    message: string | null;
    created_at: string;
  }>`
    SELECT m.code AS machine_code, ar.name AS rule_name, a.severity, a.status, a.message, a.created_at
    FROM alerts a
    JOIN machines m ON m.id = a.machine_id
    JOIN alert_rules ar ON ar.id = a.rule_id
    WHERE a.created_at::date BETWEEN ${periodStart} AND ${periodEnd}
      AND (${machineFilter}::uuid IS NULL OR a.machine_id = ${machineFilter})
      AND (${orgFilter}::uuid IS NULL OR m.organization_id = ${orgFilter})
    ORDER BY a.created_at DESC
    LIMIT ${ALERT_ROW_CAP}
  `;
  const critical = rows.filter((r) => r.severity === "CRITICAL").length;
  const warning = rows.filter((r) => r.severity === "WARNING").length;
  const open = rows.filter((r) => r.status === "OPEN").length;
  return {
    summary: { total_alerts: rows.length, open_count: open, critical_count: critical, warning_count: warning, row_cap_applied: rows.length >= ALERT_ROW_CAP },
    rows: rows.map((r) => ({ machine_code: r.machine_code, rule_name: r.rule_name, severity: r.severity, status: r.status, message: r.message, created_at: String(r.created_at) })),
  };
}

const DIAGNOSTIC_ROW_CAP = 500;

async function buildDiagnostic(scope: ReportScope, periodStart: string, periodEnd: string): Promise<ReportContent> {
  const machineFilter = scope.scopeType === "MACHINE" ? scope.machineId : null;
  const orgFilter = scope.organizationId;
  const rows = await db.sql<{
    machine_code: string;
    rule_name: string;
    score: string;
    score_band: string;
    status: string;
    first_raised_at: string;
  }>`
    SELECT m.code AS machine_code, dr.name AS rule_name, d.score, d.score_band, d.status, d.first_raised_at
    FROM diagnostic_results d
    JOIN machines m ON m.id = d.machine_id
    JOIN diagnostic_rules dr ON dr.id = d.diagnostic_rule_id
    WHERE d.first_raised_at::date BETWEEN ${periodStart} AND ${periodEnd}
      AND (${machineFilter}::uuid IS NULL OR d.machine_id = ${machineFilter})
      AND (${orgFilter}::uuid IS NULL OR d.organization_id = ${orgFilter})
    ORDER BY d.first_raised_at DESC
    LIMIT ${DIAGNOSTIC_ROW_CAP}
  `;
  const resolved = rows.filter((r) => r.status === "RESOLVED").length;
  const high = rows.filter((r) => r.score_band === "HIGH").length;
  const medium = rows.filter((r) => r.score_band === "MEDIUM").length;
  const low = rows.filter((r) => r.score_band === "LOW").length;
  return {
    summary: { total: rows.length, open_count: rows.length - resolved, resolved_count: resolved, high_count: high, medium_count: medium, low_count: low, row_cap_applied: rows.length >= DIAGNOSTIC_ROW_CAP },
    rows: rows.map((r) => ({ machine_code: r.machine_code, rule_name: r.rule_name, score: Number(r.score), score_band: r.score_band, status: r.status, first_raised_at: String(r.first_raised_at) })),
  };
}

const MAINTENANCE_ROW_CAP = 500;

async function buildMaintenance(scope: ReportScope, periodStart: string, periodEnd: string): Promise<ReportContent> {
  const machineFilter = scope.scopeType === "MACHINE" ? scope.machineId : null;
  const orgFilter = scope.organizationId;
  const requests = await db.sql<{ machine_code: string; severity: string; status: string; problem_description: string; created_at: string }>`
    SELECT m.code AS machine_code, r.severity, r.status, r.problem_description, r.created_at
    FROM maintenance_requests r
    JOIN machines m ON m.id = r.machine_id
    WHERE r.created_at::date BETWEEN ${periodStart} AND ${periodEnd}
      AND (${machineFilter}::uuid IS NULL OR r.machine_id = ${machineFilter})
      AND (${orgFilter}::uuid IS NULL OR m.organization_id = ${orgFilter})
    ORDER BY r.created_at DESC
    LIMIT ${MAINTENANCE_ROW_CAP}
  `;
  const orders = await db.sql<{ machine_code: string; title: string; priority: string; status: string; created_at: string }>`
    SELECT m.code AS machine_code, w.title, w.priority, w.status, w.created_at
    FROM work_orders w
    JOIN machines m ON m.id = w.machine_id
    WHERE w.created_at::date BETWEEN ${periodStart} AND ${periodEnd}
      AND (${machineFilter}::uuid IS NULL OR w.machine_id = ${machineFilter})
      AND (${orgFilter}::uuid IS NULL OR m.organization_id = ${orgFilter})
    ORDER BY w.created_at DESC
    LIMIT ${MAINTENANCE_ROW_CAP}
  `;
  // Real status values for maintenance_requests in this ported schema are
  // SUBMITTED -> APPROVED -> CONVERTED (confirmed against the existing
  // maintenance routes) -- "open" means not yet converted to a work order.
  const openRequests = requests.filter((r) => r.status !== "CONVERTED").length;
  const openOrders = orders.filter((o) => o.status !== "CLOSED" && o.status !== "COMPLETED").length;
  return {
    summary: { requests_total: requests.length, requests_open: openRequests, work_orders_total: orders.length, work_orders_open: openOrders },
    rows: [
      ...requests.map((r) => ({ item_type: "REQUEST", machine_code: r.machine_code, title_or_description: r.problem_description, priority_or_severity: r.severity, status: r.status, created_at: String(r.created_at) })),
      ...orders.map((o) => ({ item_type: "WORK_ORDER", machine_code: o.machine_code, title_or_description: o.title, priority_or_severity: o.priority, status: o.status, created_at: String(o.created_at) })),
    ],
  };
}

export async function buildReportContent(reportType: ReportType, scope: ReportScope, periodStart: string, periodEnd: string): Promise<ReportContent> {
  switch (reportType) {
    case "PERFORMANCE":
      return buildPerformance(scope, periodStart, periodEnd);
    case "ENERGY":
      return buildEnergy(scope, periodStart, periodEnd);
    case "EMISSION":
      return buildEmission(scope, periodStart, periodEnd);
    case "ALERT":
      return buildAlert(scope, periodStart, periodEnd);
    case "DIAGNOSTIC":
      return buildDiagnostic(scope, periodStart, periodEnd);
    case "MAINTENANCE":
      return buildMaintenance(scope, periodStart, periodEnd);
    default:
      throw new ApiError(400, "INVALID_BODY", `Unknown report_type: ${reportType}`);
  }
}
