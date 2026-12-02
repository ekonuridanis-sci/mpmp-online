import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { db } from "@/lib/server/db";
import { operationalIssueOut, type OperationalIssueRow } from "@/lib/server/serializers";
import { getIssueOr404, assertIssueInScope, computeIssuePriority, persistIssuePriority } from "@/lib/server/command-center-helpers";

// Runs the Decision Priority Engine for one issue and persists the
// result -- a derived/cache field, same discipline as
// diagnostic_results.score/score_band (migration header #6).
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "command_center.manage");
  const orgId = scopeOrgId(actor);
  const issue = await getIssueOr404(params.id);
  assertIssueInScope(orgId, issue);

  const result = await computeIssuePriority(issue);
  await persistIssuePriority(issue.id, result);

  const rows = await db.sql<OperationalIssueRow>`SELECT * FROM operational_issues WHERE id = ${issue.id}`;
  return NextResponse.json({ ...operationalIssueOut(rows[0]), priority_inputs_used: result.inputs_used });
});
