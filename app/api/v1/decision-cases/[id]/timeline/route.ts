import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { db } from "@/lib/server/db";
import { decisionCaseStatusHistoryOut, decisionApprovalOut, type DecisionCaseStatusHistoryRow, type DecisionApprovalRow } from "@/lib/server/serializers";
import { getCaseOr404, assertCaseInScope } from "@/lib/server/decision-helpers";

// Deliberately basic -- this case's own status/approval history only, not
// the original's full cross-engine Operational Event Timeline (that's
// Phase C scope, same disclosed limitation the original's own Phase B
// report states for its own /timeline).
export const GET = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "command_center.view");
  const orgId = scopeOrgId(actor);
  const decisionCase = await getCaseOr404(params.id);
  assertCaseInScope(orgId, decisionCase);

  const statusHistory = await db.sql<DecisionCaseStatusHistoryRow>`
    SELECT * FROM decision_case_status_history WHERE case_id = ${decisionCase.id} ORDER BY changed_at ASC
  `;
  const approvals = await db.sql<DecisionApprovalRow>`
    SELECT * FROM decision_approvals WHERE case_id = ${decisionCase.id} ORDER BY decided_at ASC
  `;

  return NextResponse.json({
    status_history: statusHistory.map(decisionCaseStatusHistoryOut),
    approvals: approvals.map(decisionApprovalOut),
  });
});
