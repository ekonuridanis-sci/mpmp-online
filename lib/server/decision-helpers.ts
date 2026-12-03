// Decision Support (batch 13, STEP17 Phase B equivalent) -- status
// machine, Trade-off Analysis, Recommendation Engine, and the
// separation-of-duty check for the human Decision Workflow. See the
// migration file's header comment for the full list of disclosed
// deviations from the original.
import { ApiError } from "./http";
import { db, newId, nowIso } from "./db";
import type { DecisionCaseRow, DecisionOptionRow, DecisionEvidenceRow } from "./serializers";

export const DECISION_CASE_STATUSES = ["DRAFT", "DATA_REQUESTED", "UNDER_REVIEW", "APPROVED", "REJECTED", "DEFERRED", "SUPERSEDED", "IMPLEMENTED", "CLOSED"] as const;
export const DECISION_ACTION_TYPES = ["WORK_ORDER", "MAINTENANCE_REQUEST", "INSPECTION", "CALIBRATION", "ENGINEERING_TASK", "OPERATIONAL_REVIEW", "DATA_CORRECTION", "MONITORING_TASK"] as const;
export const ENGINE_BACKED_ACTION_TYPES = new Set(["WORK_ORDER", "MAINTENANCE_REQUEST"]);
export const DECIDE_ACTIONS = ["APPROVE", "REJECT", "DEFER", "REQUEST_DATA", "SUPERSEDE"] as const;
export type DecideAction = (typeof DECIDE_ACTIONS)[number];

// A case can only gain evidence/options while it's still being assembled
// -- not once it's under review or past a decision. The same restriction
// the original's own workflow implies ("Decision Case... Evidence...
// Options" all precede the human decide() step).
export const CASE_EDITABLE_STATUSES = new Set(["DRAFT", "DATA_REQUESTED"]);

// Which decide() actions are legal from which case status, and the status
// each one moves the case to. SUPERSEDE is reachable from more than just
// UNDER_REVIEW -- a case can be superseded by a newer one even after being
// deferred, rejected, or (before an action is created) approved.
export const CASE_DECIDE_TRANSITIONS: Record<string, Partial<Record<DecideAction, string>>> = {
  UNDER_REVIEW: { APPROVE: "APPROVED", REJECT: "REJECTED", DEFER: "DEFERRED", REQUEST_DATA: "DATA_REQUESTED", SUPERSEDE: "SUPERSEDED" },
  DEFERRED: { SUPERSEDE: "SUPERSEDED" },
  REJECTED: { SUPERSEDE: "SUPERSEDED" },
  APPROVED: { SUPERSEDE: "SUPERSEDED" },
};

export async function getCaseOr404(id: string): Promise<DecisionCaseRow> {
  const rows = await db.sql<DecisionCaseRow>`SELECT * FROM decision_cases WHERE id = ${id}`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Decision case not found");
  return row;
}

export function assertCaseInScope(orgId: string | null, row: DecisionCaseRow) {
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Decision case not found");
}

export async function getOptionOr404InCase(caseId: string, optionId: string): Promise<DecisionOptionRow> {
  const rows = await db.sql<DecisionOptionRow>`SELECT * FROM decision_options WHERE id = ${optionId} AND case_id = ${caseId}`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Decision option not found on this case");
  return row;
}

export async function writeCaseStatusHistory(caseId: string, fromStatus: string | null, toStatus: string, note: string | null, changedBy: string | null) {
  await db.sql`
    INSERT INTO decision_case_status_history (id, case_id, from_status, to_status, note, changed_by, changed_at)
    VALUES (${newId()}, ${caseId}, ${fromStatus}, ${toStatus}, ${note}, ${changedBy}, ${nowIso()})
  `;
}

// ---- Separation of duty (migration header #6) ----
// Defaults ON (the more restrictive default) -- matches the original's own
// note. Read from the flat key/value system_settings table this checkout
// already has (batch-whatever's Settings page); no seed row exists, so
// absence of a stored value falls back to "enabled", same fallback
// discipline batch 12's health-weights already established.
const SEPARATION_OF_DUTY_KEY = "decision_support.separation_of_duty";

export async function isSeparationOfDutyEnabled(orgId: string | null): Promise<boolean> {
  const rows = orgId
    ? await db.sql<{ value: string }>`SELECT value FROM system_settings WHERE key = ${SEPARATION_OF_DUTY_KEY} AND organization_id = ${orgId}`
    : [];
  const globalRows = rows.length === 0
    ? await db.sql<{ value: string }>`SELECT value FROM system_settings WHERE key = ${SEPARATION_OF_DUTY_KEY} AND organization_id IS NULL`
    : [];
  const raw = rows[0]?.value ?? globalRows[0]?.value;
  if (raw === undefined) return true; // default ON
  return raw.trim().toLowerCase() !== "false" && raw.trim() !== "0";
}

export function assertSeparationOfDuty(decisionCase: DecisionCaseRow, actorId: string, enabled: boolean) {
  if (enabled && decisionCase.created_by && decisionCase.created_by === actorId) {
    throw new ApiError(
      409,
      "SEPARATION_OF_DUTY_VIOLATION",
      "Separation of duty is enabled: the user who approves a decision case cannot be the same user who created it."
    );
  }
}

// ---- Trade-off Analysis (computed-on-read only, migration header #3) ----
// Deliberately produces NO best-option/winner/rank field anywhere in its
// output -- a side-by-side comparison only, the same discipline the
// original's own Phase B notes insist on.

export interface OptionSimulationSummary {
  kpi_code: string;
  hypothetical_value: number | null;
  delta: number | null;
  is_estimate_only: boolean;
}

export interface TradeoffRow {
  option_id: string;
  title: string;
  action_type: string;
  estimated_cost: number | null;
  estimated_duration_hours: number | null;
  pros: unknown;
  cons: unknown;
  latest_simulation: OptionSimulationSummary | null;
}

export async function computeTradeoff(caseId: string): Promise<TradeoffRow[]> {
  const options = await db.sql<DecisionOptionRow>`SELECT * FROM decision_options WHERE case_id = ${caseId} ORDER BY created_at ASC`;
  const out: TradeoffRow[] = [];
  for (const o of options) {
    const simRows = await db.sql<{
      kpi_code: string;
      hypothetical_value: string | number | null;
      delta: string | number | null;
      is_estimate_only: boolean;
    }>`SELECT kpi_code, hypothetical_value, delta, is_estimate_only FROM decision_simulations WHERE option_id = ${o.id} ORDER BY created_at DESC LIMIT 1`;
    const sim = simRows[0];
    out.push({
      option_id: o.id,
      title: o.title,
      action_type: o.action_type,
      estimated_cost: o.estimated_cost !== null ? Number(o.estimated_cost) : null,
      estimated_duration_hours: o.estimated_duration_hours !== null ? Number(o.estimated_duration_hours) : null,
      pros: o.pros ?? [],
      cons: o.cons ?? [],
      latest_simulation: sim
        ? {
            kpi_code: sim.kpi_code,
            hypothetical_value: sim.hypothetical_value !== null ? Number(sim.hypothetical_value) : null,
            delta: sim.delta !== null ? Number(sim.delta) : null,
            is_estimate_only: sim.is_estimate_only,
          }
        : null,
    });
  }
  return out;
}

// ---- Recommendation Engine (computed-on-read only, migration header #3) ----
// confidence is evidence-quality only -- how much and how real the
// evidence base behind the case is -- and NEVER implies an outcome
// success probability. No ranking/"best option" field is produced; each
// option gets its own confidence and a plain-language rationale, and it
// is the human reader who decides, not this function.

export interface RecommendationEntry {
  option_id: string;
  title: string;
  confidence: number; // 0-100, evidence quality only
  rationale: string;
}

export async function computeRecommendations(caseId: string): Promise<RecommendationEntry[]> {
  const evidenceRows = await db.sql<DecisionEvidenceRow>`SELECT * FROM decision_evidence WHERE case_id = ${caseId}`;
  const options = await db.sql<DecisionOptionRow>`SELECT * FROM decision_options WHERE case_id = ${caseId} ORDER BY created_at ASC`;

  // Evidence-quality score: more evidence, and more of it linked to a
  // real source row (not a free-text MANUAL_NOTE), raises confidence --
  // capped well short of 100 so this can never read as a certainty claim.
  const linkedEvidence = evidenceRows.filter((e) => e.source_id !== null).length;
  const manualEvidence = evidenceRows.length - linkedEvidence;
  const evidenceQuality = Math.min(70, linkedEvidence * 15 + manualEvidence * 5);

  const out: RecommendationEntry[] = [];
  for (const o of options) {
    const simRows = await db.sql<{ is_estimate_only: boolean }>`
      SELECT is_estimate_only FROM decision_simulations WHERE option_id = ${o.id} ORDER BY created_at DESC LIMIT 1
    `;
    const hasRealSimulation = simRows[0] && simRows[0].is_estimate_only === false;
    const simulationBonus = hasRealSimulation ? 20 : simRows[0] ? 5 : 0;
    const confidence = Math.min(95, evidenceQuality + simulationBonus);

    const parts: string[] = [`${evidenceRows.length} piece(s) of evidence attached to this case (${linkedEvidence} linked to a real record, ${manualEvidence} manual note(s))`];
    parts.push(hasRealSimulation ? "a real what-if simulation was run for this option" : simRows[0] ? "only an estimate-only simulation exists for this option" : "no simulation has been run for this option yet");

    out.push({
      option_id: o.id,
      title: o.title,
      confidence,
      rationale: `Confidence reflects evidence quality only, not a predicted chance of success: ${parts.join("; ")}.`,
    });
  }
  return out;
}
