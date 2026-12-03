// Command Center & Decision Support (batch 12) -- foundation (the
// original's own Phase A scope). See the migration file's header comment
// for the full list of disclosed deviations.
import { ApiError } from "./http";
import { db, newId, nowIso } from "./db";
import type { MachineLite } from "./analytics-helpers";
import { fetchPeriodAverage } from "./analytics-helpers";
import { resolveTarget } from "./targets-helpers";
import { computeKpiStatus, type KpiDirection, type KpiStatus } from "./targets-engine";
import { resolvePeriod } from "./reporting-helpers";
import type { OperationalIssueRow } from "./serializers";

export const ISSUE_SOURCE_TYPES = ["ALERT", "DIAGNOSTIC", "FAILURE_EVENT", "MANUAL"] as const;
export const ISSUE_SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export const ISSUE_STATUSES = ["OPEN", "ACKNOWLEDGED", "INVESTIGATING", "ACTION_PLANNED", "IN_PROGRESS", "RESOLVED", "CLOSED", "REOPENED", "DISMISSED"] as const;
export const PRIORITY_BANDS = ["P1_CRITICAL", "P2_HIGH", "P3_MEDIUM", "P4_LOW", "P5_MONITOR"] as const;

// Every status's own allowed next statuses -- a deliberately simpler arc
// than the original's 13-status machine, but the same
// open->triage->resolve->close->reopen shape (migration header #2).
export const ISSUE_TRANSITIONS: Record<string, Set<string>> = {
  OPEN: new Set(["ACKNOWLEDGED", "DISMISSED"]),
  ACKNOWLEDGED: new Set(["INVESTIGATING", "DISMISSED"]),
  INVESTIGATING: new Set(["ACTION_PLANNED", "RESOLVED", "DISMISSED"]),
  ACTION_PLANNED: new Set(["IN_PROGRESS", "DISMISSED"]),
  IN_PROGRESS: new Set(["RESOLVED"]),
  RESOLVED: new Set(["CLOSED", "REOPENED"]),
  CLOSED: new Set(["REOPENED"]),
  REOPENED: new Set(["ACKNOWLEDGED", "INVESTIGATING"]),
  DISMISSED: new Set(["REOPENED"]),
};

export async function getIssueOr404(id: string): Promise<OperationalIssueRow> {
  const rows = await db.sql<OperationalIssueRow>`SELECT * FROM operational_issues WHERE id = ${id}`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Operational issue not found");
  return row;
}

export function assertIssueInScope(orgId: string | null, row: OperationalIssueRow) {
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Operational issue not found");
}

// Scans open Alerts, open Diagnostic Results, and recent (90-day) Failure
// Events for rows with no linked Operational Issue yet, and opens one per
// row -- idempotent via uq_operational_issue_source (ON CONFLICT DO
// NOTHING), the same pattern as batch 11's historian sync. Three signals
// instead of the original's Alerts+Diagnostics+Predictions -- see
// migration header #1.
export async function syncOperationalIssues(orgId: string | null, machineId: string | null): Promise<number> {
  const now = nowIso();
  let opened = 0;

  const scopeConds = (alias: string) => {
    const conds: string[] = [];
    const params: string[] = [];
    if (machineId) { params.push(machineId); conds.push(`${alias}.machine_id = $${params.length}`); }
    return { conds, params };
  };

  // ALERT: open alerts (OPEN/ACKNOWLEDGED), severity WARNING/CRITICAL mapped to MEDIUM/CRITICAL.
  {
    const { conds, params } = scopeConds("a");
    conds.push("a.status IN ('OPEN', 'ACKNOWLEDGED')");
    conds.push("li.id IS NULL");
    if (orgId) { params.push(orgId); conds.push(`m.organization_id = $${params.length}`); }
    const rows = (await db.sql.unsafe(`
      SELECT a.id, a.machine_id, m.organization_id, a.severity, a.kpi_code, a.message
      FROM alerts a
      JOIN machines m ON m.id = a.machine_id
      LEFT JOIN operational_issues li ON li.source_type = 'ALERT' AND li.source_id = a.id
      WHERE ${conds.join(" AND ")}
    `, params)) as unknown as { id: string; machine_id: string; organization_id: string; severity: string; kpi_code: string; message: string | null }[];
    for (const r of rows) {
      const severity = r.severity === "CRITICAL" ? "CRITICAL" : "MEDIUM";
      await db.sql`
        INSERT INTO operational_issues (id, organization_id, machine_id, title, description, source_type, source_id, severity, status, opened_at, is_demo, created_at, updated_at)
        VALUES (${newId()}, ${r.organization_id}, ${r.machine_id}, ${`Alert: ${r.kpi_code}`}, ${r.message}, 'ALERT', ${r.id}, ${severity}, 'OPEN', ${now}, false, ${now}, ${now})
        ON CONFLICT (source_type, source_id) WHERE source_id IS NOT NULL DO NOTHING
      `;
      opened++;
    }
  }

  // DIAGNOSTIC: open diagnostic_results, score_band LOW/MEDIUM/HIGH mapped 1:1.
  {
    const { conds, params } = scopeConds("d");
    conds.push("d.status = 'OPEN'");
    conds.push("li.id IS NULL");
    if (orgId) { params.push(orgId); conds.push(`d.organization_id = $${params.length}`); }
    const rows = (await db.sql.unsafe(`
      SELECT d.id, d.machine_id, d.organization_id, d.score_band, dr.name AS rule_name
      FROM diagnostic_results d
      JOIN diagnostic_rules dr ON dr.id = d.diagnostic_rule_id
      LEFT JOIN operational_issues li ON li.source_type = 'DIAGNOSTIC' AND li.source_id = d.id
      WHERE ${conds.join(" AND ")}
    `, params)) as unknown as { id: string; machine_id: string; organization_id: string; score_band: string; rule_name: string }[];
    for (const r of rows) {
      await db.sql`
        INSERT INTO operational_issues (id, organization_id, machine_id, title, description, source_type, source_id, severity, status, opened_at, is_demo, created_at, updated_at)
        VALUES (${newId()}, ${r.organization_id}, ${r.machine_id}, ${`Diagnostic: ${r.rule_name}`}, NULL, 'DIAGNOSTIC', ${r.id}, ${r.score_band}, 'OPEN', ${now}, false, ${now}, ${now})
        ON CONFLICT (source_type, source_id) WHERE source_id IS NOT NULL DO NOTHING
      `;
      opened++;
    }
  }

  // FAILURE_EVENT: last 90 days, free-text severity normalized and
  // defaulted to MEDIUM when it isn't one of the 4 known levels.
  {
    const { conds, params } = scopeConds("f");
    conds.push("f.detected_at >= now() - interval '90 days'");
    conds.push("li.id IS NULL");
    if (orgId) { params.push(orgId); conds.push(`m.organization_id = $${params.length}`); }
    const rows = (await db.sql.unsafe(`
      SELECT f.id, f.machine_id, m.organization_id, f.severity, fc.description AS failure_description
      FROM failure_events f
      JOIN machines m ON m.id = f.machine_id
      JOIN failure_codes fc ON fc.id = f.failure_code_id
      LEFT JOIN operational_issues li ON li.source_type = 'FAILURE_EVENT' AND li.source_id = f.id
      WHERE ${conds.join(" AND ")}
    `, params)) as unknown as { id: string; machine_id: string; organization_id: string; severity: string; failure_description: string }[];
    for (const r of rows) {
      const normalized = (r.severity ?? "").toUpperCase();
      const severity = (ISSUE_SEVERITIES as readonly string[]).includes(normalized) ? normalized : "MEDIUM";
      await db.sql`
        INSERT INTO operational_issues (id, organization_id, machine_id, title, description, source_type, source_id, severity, status, opened_at, is_demo, created_at, updated_at)
        VALUES (${newId()}, ${r.organization_id}, ${r.machine_id}, ${`Failure: ${r.failure_description}`}, NULL, 'FAILURE_EVENT', ${r.id}, ${severity}, 'OPEN', ${now}, false, ${now}, ${now})
        ON CONFLICT (source_type, source_id) WHERE source_id IS NOT NULL DO NOTHING
      `;
      opened++;
    }
  }

  return opened;
}

export async function writeIssueStatusHistory(issueId: string, fromStatus: string | null, toStatus: string, note: string | null, changedBy: string | null) {
  await db.sql`
    INSERT INTO operational_issue_status_history (id, issue_id, from_status, to_status, note, changed_by, changed_at)
    VALUES (${newId()}, ${issueId}, ${fromStatus}, ${toStatus}, ${note}, ${changedBy}, ${nowIso()})
  `;
}

// ---- Issue Correlation Engine (computed-on-read, migration header #5) ----

export interface IssueCorrelation {
  related_issue_id: string;
  related_issue_title: string;
  correlation_type: "TEMPORAL_PROXIMITY" | "SHARED_ALERT_KPI";
  confidence_band: "LOW" | "MEDIUM" | "HIGH";
  narrative: string;
}

const TEMPORAL_WINDOW_HOURS = 24;

export async function getIssueCorrelations(issue: OperationalIssueRow): Promise<IssueCorrelation[]> {
  const results: IssueCorrelation[] = [];

  // TEMPORAL_PROXIMITY: other non-terminal issues on the same machine
  // opened within the window, either side.
  const temporalRows = await db.sql<{ id: string; title: string; opened_at: string | Date }>`
    SELECT id, title, opened_at FROM operational_issues
    WHERE machine_id = ${issue.machine_id} AND id != ${issue.id}
      AND status NOT IN ('CLOSED', 'DISMISSED')
      AND ABS(EXTRACT(EPOCH FROM (opened_at - ${issue.opened_at}::timestamptz))) <= ${TEMPORAL_WINDOW_HOURS * 3600}
  `;
  for (const r of temporalRows) {
    const hours = Math.abs((new Date(r.opened_at).getTime() - new Date(issue.opened_at).getTime()) / 3600000);
    const band: "LOW" | "MEDIUM" | "HIGH" = hours <= 2 ? "HIGH" : hours <= 8 ? "MEDIUM" : "LOW";
    results.push({
      related_issue_id: r.id,
      related_issue_title: r.title,
      correlation_type: "TEMPORAL_PROXIMITY",
      confidence_band: band,
      narrative: `This issue and "${r.title}" were both opened on the same machine within ${hours.toFixed(1)}h of each other -- they may be related, but this is not a confirmed causal link.`,
    });
  }

  // SHARED_ALERT_KPI: only when this issue's own source is an alert.
  if (issue.source_type === "ALERT" && issue.source_id) {
    const kpiRows = await db.sql<{ kpi_code: string }>`SELECT kpi_code FROM alerts WHERE id = ${issue.source_id}`;
    const kpiCode = kpiRows[0]?.kpi_code;
    if (kpiCode) {
      const sharedRows = await db.sql<{ id: string; title: string }>`
        SELECT oi.id, oi.title FROM operational_issues oi
        JOIN alerts a ON a.id = oi.source_id AND oi.source_type = 'ALERT'
        WHERE oi.machine_id = ${issue.machine_id} AND oi.id != ${issue.id}
          AND oi.status NOT IN ('CLOSED', 'DISMISSED') AND a.kpi_code = ${kpiCode}
      `;
      for (const r of sharedRows) {
        if (results.some((c) => c.related_issue_id === r.id)) continue;
        results.push({
          related_issue_id: r.id,
          related_issue_title: r.title,
          correlation_type: "SHARED_ALERT_KPI",
          confidence_band: "MEDIUM",
          narrative: `This issue and "${r.title}" both trace back to alerts on the same KPI (${kpiCode}) -- a possible shared root cause, not a confirmed one.`,
        });
      }
    }
  }

  return results;
}

// ---- Decision Priority Engine (migration header #6) ----

const SEVERITY_POINTS: Record<string, number> = { LOW: 20, MEDIUM: 45, HIGH: 70, CRITICAL: 95 };
const CRITICALITY_POINTS: Record<string, number> = { LOW: 20, MEDIUM: 45, HIGH: 70, CRITICAL: 95 };

export interface PriorityResult {
  priority_score: number;
  priority_band: (typeof PRIORITY_BANDS)[number];
  priority_confidence: number;
  inputs_used: string[];
}

export async function computeIssuePriority(issue: OperationalIssueRow): Promise<PriorityResult> {
  const inputsAvailable: number[] = [];
  const inputsUsed: string[] = [];

  // Input 1: issue severity -- always available.
  inputsAvailable.push(SEVERITY_POINTS[issue.severity] ?? 45);
  inputsUsed.push("severity");

  // Input 2: the linked machine's own asset criticality (batch 10), when
  // the machine has a linked asset with an assessed criticality.
  const assetRows = await db.sql<{ criticality: string | null }>`
    SELECT criticality FROM assets WHERE machine_id = ${issue.machine_id} AND criticality IS NOT NULL LIMIT 1
  `;
  const criticality = assetRows[0]?.criticality ?? null;
  if (criticality) {
    inputsAvailable.push(CRITICALITY_POINTS[criticality] ?? 45);
    inputsUsed.push("asset_criticality");
  }

  // Input 3: issue age -- older open issues get a small urgency boost,
  // capped so age alone can never dominate severity/criticality.
  const ageHours = (Date.now() - new Date(issue.opened_at).getTime()) / 3600000;
  const agePoints = Math.min(100, (ageHours / 48) * 100);
  inputsAvailable.push(agePoints);
  inputsUsed.push("age");

  // Input 4: correlation count -- more corroborating signals raises
  // apparent impact, also capped.
  const correlations = await getIssueCorrelations(issue);
  const correlationPoints = Math.min(100, correlations.length * 25);
  inputsAvailable.push(correlationPoints);
  inputsUsed.push("correlation_count");

  const TOTAL_POSSIBLE_INPUTS = 4; // severity, asset_criticality, age, correlation_count
  const score = inputsAvailable.reduce((s, v) => s + v, 0) / inputsAvailable.length;
  const confidence = (inputsUsed.length / TOTAL_POSSIBLE_INPUTS) * 100;

  const band: (typeof PRIORITY_BANDS)[number] =
    score >= 80 ? "P1_CRITICAL" : score >= 60 ? "P2_HIGH" : score >= 40 ? "P3_MEDIUM" : score >= 20 ? "P4_LOW" : "P5_MONITOR";

  return { priority_score: Number(score.toFixed(2)), priority_band: band, priority_confidence: Number(confidence.toFixed(2)), inputs_used: inputsUsed };
}

export async function persistIssuePriority(issueId: string, result: PriorityResult): Promise<void> {
  await db.sql`
    UPDATE operational_issues
    SET priority_score = ${result.priority_score}, priority_band = ${result.priority_band},
        priority_confidence = ${result.priority_confidence}, priority_computed_at = ${nowIso()}, updated_at = ${nowIso()}
    WHERE id = ${issueId}
  `;
}

// ---- Operational Health Score (computed-on-read, migration header #3/#4) ----

export interface HealthComponent {
  score: number | null;
  weight: number;
  message: string;
}

export interface MachineHealth {
  machine_id: string;
  machine_code: string;
  machine_name: string;
  overall_score: number | null;
  components: Record<string, HealthComponent>;
}

export type HealthWeights = Record<string, number>;

const STATUS_POINTS: Record<KpiStatus, number | null> = {
  EXCELLENT: 100,
  GOOD: 85,
  NORMAL: 65,
  WARNING: 35,
  CRITICAL: 0,
  NO_TARGET: null,
  NO_DATA: null,
};

async function kpiPerformanceComponent(machine: MachineLite): Promise<HealthComponent> {
  const { start, end } = resolvePeriod("LAST_30_DAYS");
  const codes: { code: string; direction: KpiDirection }[] = [
    { code: "BOILER_DIRECT_EFFICIENCY", direction: "HIGHER_IS_BETTER" },
    { code: "BOILER_SPECIFIC_FUEL_CONSUMPTION", direction: "LOWER_IS_BETTER" },
  ];
  const points: number[] = [];
  const labels: string[] = [];
  for (const { code, direction } of codes) {
    const actual = await fetchPeriodAverage(machine.id, code, start, end);
    const resolved = await resolveTarget(machine, code, end);
    const target = resolved?.row ?? null;
    const bands = target
      ? { excellentDeviation: Number(target.excellent_deviation_pct), warningDeviation: Number(target.warning_deviation_pct), criticalDeviation: Number(target.critical_deviation_pct) }
      : null;
    const status = computeKpiStatus(actual, target ? Number(target.target_value) : null, direction, bands);
    const pts = STATUS_POINTS[status];
    if (pts !== null) { points.push(pts); labels.push(`${code}=${status}`); }
  }
  if (points.length === 0) {
    return { score: null, weight: 0, message: "No target/data for BOILER_DIRECT_EFFICIENCY or BOILER_SPECIFIC_FUEL_CONSUMPTION in the last 30 days." };
  }
  const avg = points.reduce((s, v) => s + v, 0) / points.length;
  return { score: Number(avg.toFixed(2)), weight: 0, message: labels.join(", ") };
}

async function alertsComponent(machine: MachineLite): Promise<HealthComponent> {
  const rows = await db.sql<{ severity: string }>`SELECT severity FROM alerts WHERE machine_id = ${machine.id} AND status IN ('OPEN', 'ACKNOWLEDGED')`;
  const penalty = rows.reduce((s, r) => s + (r.severity === "CRITICAL" ? 25 : 10), 0);
  const score = Math.max(0, 100 - penalty);
  return { score, weight: 0, message: rows.length === 0 ? "No open alerts." : `${rows.length} open alert(s).` };
}

async function diagnosticsComponent(machine: MachineLite): Promise<HealthComponent> {
  const rows = await db.sql<{ score_band: string }>`SELECT score_band FROM diagnostic_results WHERE machine_id = ${machine.id} AND status = 'OPEN'`;
  const weight: Record<string, number> = { LOW: 5, MEDIUM: 15, HIGH: 30 };
  const penalty = rows.reduce((s, r) => s + (weight[r.score_band] ?? 10), 0);
  const score = Math.max(0, 100 - penalty);
  return { score, weight: 0, message: rows.length === 0 ? "No open diagnostic findings." : `${rows.length} open diagnostic finding(s).` };
}

async function dataQualityComponent(machine: MachineLite): Promise<HealthComponent> {
  const rows = await db.sql<{ overall_score: string | number | null }>`
    SELECT overall_score FROM data_quality_scores WHERE machine_id = ${machine.id} AND is_latest = true ORDER BY created_at DESC LIMIT 1
  `;
  const row = rows[0];
  if (!row || row.overall_score === null) {
    return { score: null, weight: 0, message: "No data quality score computed yet for this machine." };
  }
  return { score: Number(row.overall_score), weight: 0, message: "Latest data_quality_scores.overall_score, read verbatim." };
}

async function maintenanceBacklogComponent(machine: MachineLite): Promise<HealthComponent> {
  const overdueRows = await db.sql<{ id: string }>`
    SELECT id FROM work_orders WHERE machine_id = ${machine.id} AND status IN ('DRAFT', 'SCHEDULED', 'IN_PROGRESS') AND scheduled_date IS NOT NULL AND scheduled_date < CURRENT_DATE
  `;
  const openReqRows = await db.sql<{ id: string }>`
    SELECT id FROM maintenance_requests WHERE machine_id = ${machine.id} AND status IN ('SUBMITTED', 'APPROVED')
  `;
  const penalty = overdueRows.length * 15 + openReqRows.length * 10;
  const score = Math.max(0, 100 - penalty);
  return {
    score,
    weight: 0,
    message: overdueRows.length === 0 && openReqRows.length === 0
      ? "No overdue work orders or open maintenance requests."
      : `${overdueRows.length} overdue work order(s), ${openReqRows.length} open maintenance request(s).`,
  };
}

// Single source of truth for the 5 known health-score components -- also
// imported by the health-weights route, which used to keep its own
// separate copy of this same list.
export const HEALTH_COMPONENT_CODES = ["kpi_performance", "alerts", "diagnostics", "data_quality", "maintenance_backlog"] as const;

const DEFAULT_HEALTH_WEIGHTS: HealthWeights = { kpi_performance: 0.2, alerts: 0.2, diagnostics: 0.2, data_quality: 0.2, maintenance_backlog: 0.2 };

// Stricter than just "is it an object": a first pass at this guard only
// checked typeof/Array.isArray, which correctly rejected a jsonb STRING
// SCALAR (the original double-encoding bug's shape) but did NOT reject an
// object that merely had stray extra keys alongside the real ones -- which
// is exactly what one manual test PUT produced while that string-shaped
// row was still live (the PUT handler's `{ ...current, ...body.weights }`
// merge spread the corrupted string's 99 characters into 99 numeric-keyed
// properties, which the previous guard then happily accepted as "valid"
// on the next read). This version only ever trusts the 5 known component
// keys and drops everything else, so a row can only ever come back clean
// -- whatever shape of junk got into it historically.
function sanitizeWeights(value: unknown): HealthWeights | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const clean: HealthWeights = {};
  for (const code of HEALTH_COMPONENT_CODES) {
    const v = record[code];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) clean[code] = v;
  }
  // If none of the 5 known keys came through with a valid number, this
  // row isn't usable at all (e.g. the all-garbage string-spread case, or
  // a row with every key renamed/missing) -- treat it the same as "no
  // override exists" rather than handing back an empty weights object.
  return Object.keys(clean).length > 0 ? clean : null;
}

export async function getHealthWeights(orgId: string | null): Promise<HealthWeights> {
  if (orgId) {
    const orgRows = await db.sql<{ weights: unknown }>`SELECT weights FROM command_center_health_weights WHERE organization_id = ${orgId}`;
    const clean = orgRows[0] && sanitizeWeights(orgRows[0].weights);
    if (clean) return clean;
  }
  const globalRows = await db.sql<{ weights: unknown }>`SELECT weights FROM command_center_health_weights WHERE organization_id IS NULL`;
  const cleanGlobal = globalRows[0] && sanitizeWeights(globalRows[0].weights);
  if (cleanGlobal) return cleanGlobal;
  return DEFAULT_HEALTH_WEIGHTS;
}

export async function setHealthWeights(orgId: string | null, weights: HealthWeights, actorId: string): Promise<void> {
  if (orgId === null) {
    await db.sql`
      UPDATE command_center_health_weights SET weights = ${db.sql.json(weights)}, updated_at = ${nowIso()}, updated_by = ${actorId}
      WHERE organization_id IS NULL
    `;
    return;
  }
  const existing = await db.sql<{ id: string }>`SELECT id FROM command_center_health_weights WHERE organization_id = ${orgId}`;
  if (existing[0]) {
    await db.sql`
      UPDATE command_center_health_weights SET weights = ${db.sql.json(weights)}, updated_at = ${nowIso()}, updated_by = ${actorId}
      WHERE organization_id = ${orgId}
    `;
  } else {
    await db.sql`
      INSERT INTO command_center_health_weights (id, organization_id, weights, updated_at, updated_by)
      VALUES (${newId()}, ${orgId}, ${db.sql.json(weights)}, ${nowIso()}, ${actorId})
    `;
  }
}

// Computed fresh on every call -- migration header #4. Never persisted,
// so it can never go stale the way a cached/ledger score could.
export async function computeMachineHealth(machine: MachineLite, weights: HealthWeights): Promise<MachineHealth> {
  const components: Record<string, HealthComponent> = {
    kpi_performance: await kpiPerformanceComponent(machine),
    alerts: await alertsComponent(machine),
    diagnostics: await diagnosticsComponent(machine),
    data_quality: await dataQualityComponent(machine),
    maintenance_backlog: await maintenanceBacklogComponent(machine),
  };
  for (const key of Object.keys(components)) {
    components[key].weight = weights[key] ?? 0;
  }

  const scorable = Object.entries(components).filter(([, c]) => c.score !== null);
  let overall: number | null = null;
  if (scorable.length > 0) {
    const weightSum = scorable.reduce((s, [, c]) => s + c.weight, 0);
    overall = weightSum > 0
      ? Number((scorable.reduce((s, [, c]) => s + (c.score as number) * c.weight, 0) / weightSum).toFixed(2))
      : Number((scorable.reduce((s, [, c]) => s + (c.score as number), 0) / scorable.length).toFixed(2));
  }

  return { machine_id: machine.id, machine_code: machine.code, machine_name: machine.name, overall_score: overall, components };
}
