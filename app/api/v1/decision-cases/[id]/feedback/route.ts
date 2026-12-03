import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db, newId, nowIso } from "@/lib/server/db";
import { decisionFeedbackOut, type DecisionFeedbackRow } from "@/lib/server/serializers";
import { getCaseOr404, assertCaseInScope } from "@/lib/server/decision-helpers";

// Decision Feedback: strictly informational context (migration header
// deviation #8, database-level CHECK-pinned is_informational_only=true).
// Nothing in the Recommendation Engine (lib/server/decision-helpers.ts,
// unchanged since batch 13) reads this table -- feedback can never move a
// confidence score or a rule threshold.
export const GET = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "command_center.view");
  const orgId = scopeOrgId(actor);
  const decisionCase = await getCaseOr404(params.id);
  assertCaseInScope(orgId, decisionCase);

  const rows = await db.sql<DecisionFeedbackRow>`SELECT * FROM decision_feedback WHERE case_id = ${decisionCase.id} ORDER BY created_at DESC`;
  return NextResponse.json(rows.map(decisionFeedbackOut));
});

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "command_center.view");
  const orgId = scopeOrgId(actor);
  const decisionCase = await getCaseOr404(params.id);
  assertCaseInScope(orgId, decisionCase);

  const body = (await req.json()) as { feedback_text?: string; usefulness_rating?: number };
  if (!body.feedback_text) return errorResponse(400, "INVALID_BODY", "feedback_text is required");
  if (body.usefulness_rating !== undefined && (body.usefulness_rating < 1 || body.usefulness_rating > 5)) {
    return errorResponse(400, "INVALID_BODY", "usefulness_rating must be between 1 and 5");
  }

  const id = newId();
  await db.sql`
    INSERT INTO decision_feedback (id, organization_id, case_id, feedback_text, usefulness_rating, is_informational_only, created_at, created_by)
    VALUES (${id}, ${decisionCase.organization_id}, ${decisionCase.id}, ${body.feedback_text}, ${body.usefulness_rating ?? null}, true, ${nowIso()}, ${actor.id})
  `;
  const rows = await db.sql<DecisionFeedbackRow>`SELECT * FROM decision_feedback WHERE id = ${id}`;
  return NextResponse.json(decisionFeedbackOut(rows[0]), { status: 201 });
});
