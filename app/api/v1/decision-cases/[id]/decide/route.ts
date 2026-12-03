import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db, newId, nowIso } from "@/lib/server/db";
import { decisionCaseOut, type DecisionCaseRow } from "@/lib/server/serializers";
import {
  getCaseOr404,
  assertCaseInScope,
  getOptionOr404InCase,
  writeCaseStatusHistory,
  isSeparationOfDutyEnabled,
  assertSeparationOfDuty,
  CASE_DECIDE_TRANSITIONS,
  DECIDE_ACTIONS,
  type DecideAction,
} from "@/lib/server/decision-helpers";
import { createNotificationForUser } from "@/lib/server/notification-helpers";

// The full human Decision Workflow: approve / reject / defer /
// request-data / supersede. This is the ONLY place a Decision Case's
// status can move past UNDER_REVIEW -- there is no automatic approval
// path anywhere in this codebase. Gated on decision_case.approve
// (SUPER_ADMIN/ORG_ADMIN only), a stricter permission than
// decision_case.manage, and APPROVE additionally enforces
// separation-of-duty (defaults ON) against the case's own creator.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "decision_case.approve");
  const orgId = scopeOrgId(actor);
  const decisionCase = await getCaseOr404(params.id);
  assertCaseInScope(orgId, decisionCase);

  const body = (await req.json()) as { action?: string; selected_option_id?: string; superseded_by_case_id?: string; notes?: string };
  if (!body.action || !(DECIDE_ACTIONS as readonly string[]).includes(body.action)) {
    return errorResponse(400, "INVALID_BODY", `action must be one of ${DECIDE_ACTIONS.join(", ")}`);
  }
  const action = body.action as DecideAction;

  const allowed = CASE_DECIDE_TRANSITIONS[decisionCase.status];
  const toStatus = allowed?.[action];
  if (!toStatus) {
    const validFrom = Object.entries(CASE_DECIDE_TRANSITIONS).filter(([, v]) => v[action]).map(([k]) => k);
    return errorResponse(409, "INVALID_TRANSITION", `Cannot ${action} a case from ${decisionCase.status}. This action is only valid from: ${validFrom.join(", ") || "no reachable status"}.`);
  }

  let selectedOptionId: string | null = null;
  if (action === "APPROVE") {
    if (!body.selected_option_id) return errorResponse(400, "INVALID_BODY", "selected_option_id is required to APPROVE a case");
    await getOptionOr404InCase(decisionCase.id, body.selected_option_id); // 404s if it doesn't belong to this case
    selectedOptionId = body.selected_option_id;

    const sodEnabled = await isSeparationOfDutyEnabled(orgId ?? decisionCase.organization_id);
    assertSeparationOfDuty(decisionCase, actor.id, sodEnabled);
  }

  if (action === "SUPERSEDE" && body.superseded_by_case_id) {
    const other = await getCaseOr404(body.superseded_by_case_id);
    assertCaseInScope(orgId, other);
  }

  const now = nowIso();
  await db.sql`
    UPDATE decision_cases
    SET status = ${toStatus}, selected_option_id = ${action === "APPROVE" ? selectedOptionId : decisionCase.selected_option_id},
        decided_at = ${now}, decided_by = ${actor.id}, updated_at = ${now}, updated_by = ${actor.id}
    WHERE id = ${decisionCase.id}
  `;
  await db.sql`
    INSERT INTO decision_approvals (id, case_id, action, selected_option_id, superseded_by_case_id, notes, decided_by, decided_at)
    VALUES (${newId()}, ${decisionCase.id}, ${action}, ${selectedOptionId}, ${body.superseded_by_case_id ?? null}, ${body.notes ?? null}, ${actor.id}, ${now})
  `;
  await writeCaseStatusHistory(decisionCase.id, decisionCase.status, toStatus, body.notes ?? `Decision: ${action}.`, actor.id);
  if (decisionCase.created_by) {
    await createNotificationForUser({
      orgId: decisionCase.organization_id,
      userId: decisionCase.created_by,
      eventType: "CASE_DECIDED",
      subjectType: "decision_case",
      subjectId: decisionCase.id,
      title: `Decision Case "${decisionCase.title}" was ${toStatus}`,
      body: body.notes ?? null,
    });
  }

  const rows = await db.sql<DecisionCaseRow>`SELECT * FROM decision_cases WHERE id = ${decisionCase.id}`;
  return NextResponse.json(decisionCaseOut(rows[0]));
});
