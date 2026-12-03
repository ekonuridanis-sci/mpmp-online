// Operational Insight Engine (batch 14, STEP17 Phase C equivalent) --
// template-generated, generated_by='RULE' (pinned at the database level),
// never an LLM call, same hedged "may indicate"/"is consistent with"
// language discipline as batch 12's Issue Correlation Engine. See the
// Phase C migration file's header comment (deviation #11) for why these
// 3 templates were chosen.
import { db, newId, nowIso } from "./db";
import { fetchPeriodAverage } from "./analytics-helpers";

export const INSIGHT_TYPES = ["RECURRING_ISSUE", "EFFICIENCY_DRIFT", "MAINTENANCE_BACKLOG_RISK"] as const;

const RECURRING_ISSUE_MIN_COUNT = 3;
const EFFICIENCY_DRIFT_MIN_DROP = 3; // percentage points
const BACKLOG_RISK_MIN_COUNT = 3;

async function upsertInsight(orgId: string, machineId: string | null, insightType: string, title: string, narrative: string, supportingData: unknown, holds: boolean): Promise<boolean> {
  const now = nowIso();
  const existing = await db.sql<{ id: string }>`
    SELECT id FROM operational_insights
    WHERE organization_id = ${orgId} AND insight_type = ${insightType} AND is_latest = true
      AND (machine_id = ${machineId} OR (machine_id IS NULL AND ${machineId}::uuid IS NULL))
  `;
  if (!holds) {
    if (existing.length > 0) {
      await db.sql`UPDATE operational_insights SET is_latest = false, updated_at = ${now} WHERE id = ${existing[0].id}`;
    }
    return false;
  }
  if (existing.length > 0) return false; // already current -- idempotent, no duplicate
  await db.sql`
    INSERT INTO operational_insights (id, organization_id, machine_id, insight_type, title, narrative, supporting_data, generated_by, is_latest, created_at, updated_at)
    VALUES (${newId()}, ${orgId}, ${machineId}, ${insightType}, ${title}, ${narrative}, ${db.sql.json(supportingData as object)}, 'RULE', true, ${now}, ${now})
  `;
  return true;
}

export async function generateInsights(orgId: string): Promise<number> {
  let created = 0;
  const machines = await db.sql<{ id: string; code: string; name: string }>`SELECT id, code, name FROM machines WHERE organization_id = ${orgId} AND deleted_at IS NULL`;

  for (const m of machines) {
    // RECURRING_ISSUE: 3+ Operational Issues opened on this machine in the last 30 days.
    const issueRows = await db.sql<{ count: string }>`
      SELECT COUNT(*)::int AS count FROM operational_issues WHERE machine_id = ${m.id} AND opened_at >= now() - interval '30 days'
    `;
    const issueCount = Number(issueRows[0].count);
    const recurringHolds = issueCount >= RECURRING_ISSUE_MIN_COUNT;
    if (
      await upsertInsight(
        orgId,
        m.id,
        "RECURRING_ISSUE",
        `${m.code}: possible recurring issue pattern`,
        `${m.name} (${m.code}) has had ${issueCount} Operational Issue(s) opened in the last 30 days -- this may indicate a recurring underlying problem rather than isolated incidents, though this is not a confirmed diagnosis.`,
        { issue_count_30d: issueCount },
        recurringHolds
      )
    ) created++;

    // EFFICIENCY_DRIFT: last-30d avg BOILER_DIRECT_EFFICIENCY vs the prior 30d.
    const now2 = new Date();
    const last30End = now2.toISOString().slice(0, 10);
    const last30Start = new Date(now2.getTime() - 30 * 86400000).toISOString().slice(0, 10);
    const prior30End = last30Start;
    const prior30Start = new Date(now2.getTime() - 60 * 86400000).toISOString().slice(0, 10);
    const recentAvg = await fetchPeriodAverage(m.id, "BOILER_DIRECT_EFFICIENCY", last30Start, last30End);
    const priorAvg = await fetchPeriodAverage(m.id, "BOILER_DIRECT_EFFICIENCY", prior30Start, prior30End);
    const drift = recentAvg !== null && priorAvg !== null ? priorAvg - recentAvg : null;
    const driftHolds = drift !== null && drift >= EFFICIENCY_DRIFT_MIN_DROP;
    if (
      await upsertInsight(
        orgId,
        m.id,
        "EFFICIENCY_DRIFT",
        `${m.code}: efficiency trending down`,
        driftHolds
          ? `${m.name} (${m.code})'s average BOILER_DIRECT_EFFICIENCY dropped from ${priorAvg!.toFixed(2)} to ${recentAvg!.toFixed(2)} (the prior 30 days vs the last 30 days) -- a drop this size may be consistent with developing fouling, a control issue, or a fuel-quality change, but is not a confirmed cause.`
          : "",
        { recent_avg: recentAvg, prior_avg: priorAvg, drift },
        driftHolds
      )
    ) created++;

    // MAINTENANCE_BACKLOG_RISK: 3+ overdue work orders / open maintenance requests combined.
    const overdueWo = await db.sql<{ count: string }>`
      SELECT COUNT(*)::int AS count FROM work_orders WHERE machine_id = ${m.id} AND status IN ('DRAFT', 'SCHEDULED', 'IN_PROGRESS') AND scheduled_date IS NOT NULL AND scheduled_date < CURRENT_DATE
    `;
    const openMr = await db.sql<{ count: string }>`
      SELECT COUNT(*)::int AS count FROM maintenance_requests WHERE machine_id = ${m.id} AND status IN ('SUBMITTED', 'APPROVED')
    `;
    const backlogCount = Number(overdueWo[0].count) + Number(openMr[0].count);
    const backlogHolds = backlogCount >= BACKLOG_RISK_MIN_COUNT;
    if (
      await upsertInsight(
        orgId,
        m.id,
        "MAINTENANCE_BACKLOG_RISK",
        `${m.code}: growing maintenance backlog`,
        `${m.name} (${m.code}) has ${backlogCount} overdue work order(s)/open maintenance request(s) combined -- this may indicate growing maintenance risk on this machine, though it does not by itself predict a specific failure.`,
        { overdue_work_orders: Number(overdueWo[0].count), open_maintenance_requests: Number(openMr[0].count) },
        backlogHolds
      )
    ) created++;
  }

  return created;
}
