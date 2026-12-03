import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db, nowIso } from "@/lib/server/db";
import { decisionCaseOut, type DecisionCaseRow } from "@/lib/server/serializers";
import { getCaseOr404, assertCaseInScope, writeCaseStatusHistory } from "@/lib/server/decision-helpers";

// IMPLEMENTED -> CLOSED only, manual. Not an approval act, so gated on
// decision_case.manage (same as operational_issues' own RESOLVED->CLOSED
// transition, which only requires command_center.manage).
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "decision_case.manage");
  const orgId = scopeOrgId(actor);
  const decisionCase = await getCaseOr404(params.id);
  assertCaseInScope(orgId, decisionCase);

  if (decisionCase.status !== "IMPLEMENTED") {
    return errorResponse(409, "INVALID_TRANSITION", `Cannot close a case from ${decisionCase.status}; only IMPLEMENTED can be closed.`);
  }

  const now = nowIso();
  await db.sql`UPDATE decision_cases SET status = 'CLOSED', updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${decisionCase.id}`;
  await writeCaseStatusHistory(decisionCase.id, "IMPLEMENTED", "CLOSED", "Case closed.", actor.id);

  const rows = await db.sql<DecisionCaseRow>`SELECT * FROM decision_cases WHERE id = ${decisionCase.id}`;
  return NextResponse.json(decisionCaseOut(rows[0]));
});
