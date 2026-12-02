import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { diagnosticResultOut, type DiagnosticResultRow } from "@/lib/server/serializers";
import { getDiagnosticRuleOr404, getMachineOr404, assertMachineInScope, writeMachineEvent } from "@/lib/server/diagnostics-helpers";

interface MatchedAlertRow {
  id: string;
  created_at: string | Date;
}

interface ConditionSpec {
  type?: string;
  rule_code?: string;
  [key: string]: unknown;
}

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "diagnostic.read");
  const orgId = scopeOrgId(user);
  const url = new URL(req.url);
  const machineId = url.searchParams.get("machine_id");
  const status = url.searchParams.get("status");

  let rows: DiagnosticResultRow[];
  if (orgId && machineId && status) {
    rows = await db.sql<DiagnosticResultRow>`SELECT * FROM diagnostic_results WHERE organization_id = ${orgId} AND machine_id = ${machineId} AND status = ${status} ORDER BY last_evaluated_at DESC`;
  } else if (orgId && machineId) {
    rows = await db.sql<DiagnosticResultRow>`SELECT * FROM diagnostic_results WHERE organization_id = ${orgId} AND machine_id = ${machineId} ORDER BY last_evaluated_at DESC`;
  } else if (orgId && status) {
    rows = await db.sql<DiagnosticResultRow>`SELECT * FROM diagnostic_results WHERE organization_id = ${orgId} AND status = ${status} ORDER BY last_evaluated_at DESC`;
  } else if (orgId) {
    rows = await db.sql<DiagnosticResultRow>`SELECT * FROM diagnostic_results WHERE organization_id = ${orgId} ORDER BY last_evaluated_at DESC`;
  } else if (machineId) {
    rows = await db.sql<DiagnosticResultRow>`SELECT * FROM diagnostic_results WHERE machine_id = ${machineId} ORDER BY last_evaluated_at DESC`;
  } else {
    rows = await db.sql<DiagnosticResultRow>`SELECT * FROM diagnostic_results ORDER BY last_evaluated_at DESC`;
  }
  return NextResponse.json(rows.map(diagnosticResultOut));
});

// Manual "evaluate this rule against this machine right now" action -- see
// the migration's deviation notes for why this replaces the original's
// continuous background scan. Genuinely checks the machine's real
// currently-OPEN alerts against the rule's authored ALERT_OPEN conditions
// and refuses to raise anything with zero matches. TREND conditions are
// recorded as not evaluated rather than silently skipped.
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "diagnostic.write");
  const body = (await req.json()) as { diagnostic_rule_id?: string; machine_id?: string };
  if (!body.diagnostic_rule_id || !body.machine_id) {
    return errorResponse(400, "INVALID_BODY", "diagnostic_rule_id and machine_id are required");
  }

  const rule = await getDiagnosticRuleOr404(body.diagnostic_rule_id);
  if (!rule.is_enabled) throw new ApiError(409, "RULE_DISABLED", "This diagnostic rule is disabled");
  const machine = await getMachineOr404(body.machine_id);
  assertMachineInScope(scopeOrgId(actor), machine);
  const organizationId = machine.organization_id;

  const conditions = (rule.conditions as ConditionSpec[]) ?? [];
  const matchedAlertIds = new Set<string>();
  const matchedConditions: Array<Record<string, unknown>> = [];
  let oldestMatchedAlertAt: Date | null = null;

  for (const condition of conditions) {
    if (condition.type === "ALERT_OPEN" && condition.rule_code) {
      const alertRows = await db.sql<MatchedAlertRow>`
        SELECT a.id, a.created_at FROM alerts a JOIN alert_rules ar ON ar.id = a.rule_id
        WHERE a.machine_id = ${machine.id} AND a.status = 'OPEN' AND ar.code = ${condition.rule_code}
      `;
      for (const a of alertRows) {
        matchedAlertIds.add(a.id);
        const createdAt = new Date(a.created_at);
        if (oldestMatchedAlertAt === null || createdAt < oldestMatchedAlertAt) oldestMatchedAlertAt = createdAt;
      }
      matchedConditions.push({ type: "ALERT_OPEN", rule_code: condition.rule_code, evaluated: true, matched: alertRows.length > 0, alert_ids: alertRows.map((a) => a.id) });
    } else {
      matchedConditions.push({ type: condition.type ?? "UNKNOWN", evaluated: false, reason: "TREND/other condition types are not evaluated in this ported platform (no trend/historian analysis engine)." });
    }
  }

  if (matchedAlertIds.size === 0) {
    return errorResponse(400, "NO_MATCHING_ALERTS", "No matching open alerts found for this rule's ALERT_OPEN conditions on this machine -- a diagnostic can only be raised when at least one currently holds.");
  }

  const now = nowIso();
  const existing = await db.sql<DiagnosticResultRow>`
    SELECT * FROM diagnostic_results WHERE diagnostic_rule_id = ${rule.id} AND machine_id = ${machine.id} AND status IN ('OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS') LIMIT 1
  `;

  const hoursOpen = oldestMatchedAlertAt ? Math.max(0, (Date.now() - oldestMatchedAlertAt.getTime()) / 3_600_000) : 0;

  if (existing[0]) {
    const row = existing[0];
    const score = Math.min(100, Math.max(0,
      Number(rule.severity_points) + Number(rule.support_points_per_condition) * matchedAlertIds.size +
      Number(rule.persistence_points_per_hour) * hoursOpen + (row.is_recurrent ? Number(rule.recurrence_points) : 0)
    ));
    const scoreBand = score < 40 ? "LOW" : score < 70 ? "MEDIUM" : "HIGH";
    await db.sql`
      UPDATE diagnostic_results SET
        matched_alert_ids = ${JSON.stringify(Array.from(matchedAlertIds))},
        matched_conditions = ${JSON.stringify(matchedConditions)},
        score = ${score}, score_band = ${scoreBand}, last_evaluated_at = ${now}, updated_at = ${now}, updated_by = ${actor.id}
      WHERE id = ${row.id}
    `;
    const rows = await db.sql<DiagnosticResultRow>`SELECT * FROM diagnostic_results WHERE id = ${row.id}`;
    return NextResponse.json(diagnosticResultOut(rows[0]));
  }

  const recurrenceRows = await db.sql<{ count: string }>`
    SELECT count(*)::text AS count FROM diagnostic_results
    WHERE diagnostic_rule_id = ${rule.id} AND machine_id = ${machine.id} AND status = 'RESOLVED' AND resolved_at >= now() - interval '30 days'
  `;
  const priorCount = Number(recurrenceRows[0]?.count ?? 0);
  const isRecurrent = priorCount > 0;
  const occurrenceCount30d = priorCount + 1;

  const score = Math.min(100, Math.max(0,
    Number(rule.severity_points) + Number(rule.support_points_per_condition) * matchedAlertIds.size +
    Number(rule.persistence_points_per_hour) * hoursOpen + (isRecurrent ? Number(rule.recurrence_points) : 0)
  ));
  const scoreBand = score < 40 ? "LOW" : score < 70 ? "MEDIUM" : "HIGH";

  const id = newId();
  await db.sql`
    INSERT INTO diagnostic_results (
      id, diagnostic_rule_id, machine_id, organization_id, matched_alert_ids, matched_conditions,
      score, score_band, confidence, is_recurrent, occurrence_count_30d, status,
      first_raised_at, last_evaluated_at, is_demo, created_at, updated_at, created_by, updated_by
    ) VALUES (
      ${id}, ${rule.id}, ${machine.id}, ${organizationId}, ${JSON.stringify(Array.from(matchedAlertIds))}, ${JSON.stringify(matchedConditions)},
      ${score}, ${scoreBand}, ${rule.base_confidence}, ${isRecurrent}, ${occurrenceCount30d}, 'OPEN',
      ${now}, ${now}, false, ${now}, ${now}, ${actor.id}, ${actor.id}
    )
  `;
  await writeMachineEvent({
    machineId: machine.id, organizationId, eventType: "DIAGNOSTIC_RAISED",
    title: `Diagnostic raised: ${rule.name}`, diagnosticResultId: id,
    alertId: Array.from(matchedAlertIds)[0], data: { score, score_band: scoreBand },
  });
  const rows = await db.sql<DiagnosticResultRow>`SELECT * FROM diagnostic_results WHERE id = ${id}`;
  return NextResponse.json(diagnosticResultOut(rows[0]), { status: 201 });
});
