import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db, nowIso } from "@/lib/server/db";
import { decisionCaseOut, type DecisionCaseRow } from "@/lib/server/serializers";
import { getCaseOr404, assertCaseInScope, writeCaseStatusHistory } from "@/lib/server/decision-helpers";
import { createNotification } from "@/lib/server/notification-helpers";

// DRAFT or DATA_REQUESTED -> UNDER_REVIEW. Requires at least one option,
// since there is nothing for a reviewer to decide between otherwise.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "decision_case.manage");
  const orgId = scopeOrgId(actor);
  const decisionCase = await getCaseOr404(params.id);
  assertCaseInScope(orgId, decisionCase);

  if (decisionCase.status !== "DRAFT" && decisionCase.status !== "DATA_REQUESTED") {
    return errorResponse(409, "INVALID_TRANSITION", `Cannot submit a case from ${decisionCase.status}; only DRAFT or DATA_REQUESTED can be submitted for review.`);
  }
  const optionCountRows = await db.sql<{ count: string }>`SELECT count(*) FROM decision_options WHERE case_id = ${decisionCase.id}`;
  if (Number(optionCountRows[0].count) === 0) {
    return errorResponse(409, "NO_OPTIONS", "At least one Decision Option is required before a case can be submitted for review.");
  }

  const now = nowIso();
  await db.sql`UPDATE decision_cases SET status = 'UNDER_REVIEW', updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${decisionCase.id}`;
  await writeCaseStatusHistory(decisionCase.id, decisionCase.status, "UNDER_REVIEW", "Submitted for review.", actor.id);
  await createNotification({
    orgId: decisionCase.organization_id,
    permissionCode: "decision_case.approve",
    eventType: "CASE_SUBMITTED",
    subjectType: "decision_case",
    subjectId: decisionCase.id,
    title: `Decision Case "${decisionCase.title}" needs your decision`,
    body: "Submitted for review and awaiting an APPROVE/REJECT/DEFER/REQUEST_DATA decision.",
  });

  const rows = await db.sql<DecisionCaseRow>`SELECT * FROM decision_cases WHERE id = ${decisionCase.id}`;
  return NextResponse.json(decisionCaseOut(rows[0]));
});
