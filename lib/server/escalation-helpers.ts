// Escalation Framework (batch 14, STEP17 Phase C equivalent) --
// computed-on-read evaluation that idempotently upserts escalation_events
// via the partial unique index on (rule_id, subject_key) WHERE
// resolved_at IS NULL. See the Phase C migration file's header comment
// (deviation #9) for why these 4 trigger types were chosen.
import { db, newId, nowIso } from "./db";

export const ESCALATION_TRIGGER_TYPES = ["CASE_STALE", "ACTION_OVERDUE", "HIGH_PRIORITY_ISSUE_NO_CASE", "UNVERIFIED_IMPLEMENTED_CASE"] as const;

interface CandidateRow {
  subject_id: string;
  subject_label: string;
  message: string;
}

async function findCaseStaleCandidates(orgId: string, thresholdHours: number): Promise<CandidateRow[]> {
  const rows = await db.sql<{ id: string; title: string; status: string; updated_at: string }>`
    SELECT id, title, status, updated_at FROM decision_cases
    WHERE organization_id = ${orgId} AND status IN ('DRAFT', 'DATA_REQUESTED', 'UNDER_REVIEW')
      AND updated_at < now() - (${thresholdHours}::text || ' hours')::interval
  `;
  return rows.map((r) => ({
    subject_id: r.id,
    subject_label: `case:${r.id}`,
    message: `Decision Case "${r.title}" has been sitting in ${r.status} for more than ${thresholdHours}h without an update.`,
  }));
}

async function findActionOverdueCandidates(orgId: string, thresholdHours: number): Promise<CandidateRow[]> {
  const rows = await db.sql<{ id: string; action_type: string; status: string; case_title: string }>`
    SELECT da.id, da.action_type, da.status, dc.title AS case_title
    FROM decision_actions da
    JOIN decision_cases dc ON dc.id = da.case_id
    WHERE dc.organization_id = ${orgId} AND da.status IN ('PENDING', 'DISPATCHED')
      AND da.updated_at < now() - (${thresholdHours}::text || ' hours')::interval
  `;
  return rows.map((r) => ({
    subject_id: r.id,
    subject_label: `action:${r.id}`,
    message: `Decision Action (${r.action_type}) on case "${r.case_title}" has been ${r.status} for more than ${thresholdHours}h.`,
  }));
}

async function findHighPriorityIssueNoCaseCandidates(orgId: string, thresholdHours: number): Promise<CandidateRow[]> {
  const rows = await db.sql<{ id: string; title: string; priority_band: string }>`
    SELECT oi.id, oi.title, oi.priority_band
    FROM operational_issues oi
    WHERE oi.organization_id = ${orgId} AND oi.priority_band IN ('P1_CRITICAL', 'P2_HIGH')
      AND oi.status NOT IN ('CLOSED', 'DISMISSED')
      AND oi.opened_at < now() - (${thresholdHours}::text || ' hours')::interval
      AND NOT EXISTS (SELECT 1 FROM decision_cases dc WHERE dc.operational_issue_id = oi.id)
  `;
  return rows.map((r) => ({
    subject_id: r.id,
    subject_label: `issue:${r.id}`,
    message: `Operational Issue "${r.title}" (${r.priority_band}) has been open for more than ${thresholdHours}h with no Decision Case opened against it.`,
  }));
}

async function findUnverifiedImplementedCaseCandidates(orgId: string, thresholdHours: number): Promise<CandidateRow[]> {
  const rows = await db.sql<{ id: string; title: string }>`
    SELECT dc.id, dc.title
    FROM decision_cases dc
    WHERE dc.organization_id = ${orgId} AND dc.status = 'IMPLEMENTED'
      AND dc.updated_at < now() - (${thresholdHours}::text || ' hours')::interval
      AND NOT EXISTS (SELECT 1 FROM decision_verifications dv WHERE dv.case_id = dc.id)
  `;
  return rows.map((r) => ({
    subject_id: r.id,
    subject_label: `case:${r.id}`,
    message: `Decision Case "${r.title}" has been IMPLEMENTED for more than ${thresholdHours}h with no verification recorded yet.`,
  }));
}

const SUBJECT_TYPE_BY_TRIGGER: Record<string, string> = {
  CASE_STALE: "decision_case",
  ACTION_OVERDUE: "decision_action",
  HIGH_PRIORITY_ISSUE_NO_CASE: "operational_issue",
  UNVERIFIED_IMPLEMENTED_CASE: "decision_case",
};

export interface NewEscalationEvent {
  id: string;
  message: string;
}

export async function evaluateEscalationRules(orgId: string): Promise<NewEscalationEvent[]> {
  const rules = await db.sql<{ id: string; trigger_type: string; threshold_hours: number }>`
    SELECT id, trigger_type, threshold_hours FROM escalation_rules WHERE organization_id = ${orgId} AND is_active = true
  `;
  const createdEvents: NewEscalationEvent[] = [];
  const now = nowIso();
  for (const rule of rules) {
    let candidates: CandidateRow[];
    switch (rule.trigger_type) {
      case "CASE_STALE":
        candidates = await findCaseStaleCandidates(orgId, rule.threshold_hours);
        break;
      case "ACTION_OVERDUE":
        candidates = await findActionOverdueCandidates(orgId, rule.threshold_hours);
        break;
      case "HIGH_PRIORITY_ISSUE_NO_CASE":
        candidates = await findHighPriorityIssueNoCaseCandidates(orgId, rule.threshold_hours);
        break;
      case "UNVERIFIED_IMPLEMENTED_CASE":
        candidates = await findUnverifiedImplementedCaseCandidates(orgId, rule.threshold_hours);
        break;
      default:
        candidates = [];
    }
    const subjectType = SUBJECT_TYPE_BY_TRIGGER[rule.trigger_type];
    for (const c of candidates) {
      const newId_ = newId();
      const result = await db.sql`
        INSERT INTO escalation_events (id, organization_id, rule_id, trigger_type, subject_type, subject_id, subject_key, message, triggered_at, created_at, updated_at)
        VALUES (${newId_}, ${orgId}, ${rule.id}, ${rule.trigger_type}, ${subjectType}, ${c.subject_id}, ${c.subject_label}, ${c.message}, ${now}, ${now}, ${now})
        ON CONFLICT (rule_id, subject_key) WHERE resolved_at IS NULL DO NOTHING
        RETURNING id
      `;
      if (result.length > 0) createdEvents.push({ id: newId_, message: c.message });
    }
  }
  return createdEvents;
}
