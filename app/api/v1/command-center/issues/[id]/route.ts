import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { db } from "@/lib/server/db";
import { operationalIssueOut, operationalIssueStatusHistoryOut, type OperationalIssueStatusHistoryRow } from "@/lib/server/serializers";
import { getIssueOr404, assertIssueInScope, getIssueCorrelations } from "@/lib/server/command-center-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "command_center.view");
  const orgId = scopeOrgId(actor);
  const issue = await getIssueOr404(params.id);
  assertIssueInScope(orgId, issue);

  const historyRows = await db.sql<OperationalIssueStatusHistoryRow>`
    SELECT * FROM operational_issue_status_history WHERE issue_id = ${issue.id} ORDER BY changed_at ASC
  `;
  const correlations = await getIssueCorrelations(issue);

  return NextResponse.json({
    ...operationalIssueOut(issue),
    status_history: historyRows.map(operationalIssueStatusHistoryOut),
    correlations,
  });
});
