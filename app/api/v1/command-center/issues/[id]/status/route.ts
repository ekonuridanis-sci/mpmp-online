import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db, nowIso } from "@/lib/server/db";
import { operationalIssueOut, type OperationalIssueRow } from "@/lib/server/serializers";
import { getIssueOr404, assertIssueInScope, writeIssueStatusHistory, ISSUE_TRANSITIONS } from "@/lib/server/command-center-helpers";

// Transitions an issue's status through the fixed 9-status arc (migration
// header #2), writing an append-only operational_issue_status_history
// row -- status itself is mutated on operational_issues (the current
// state), history is never rewritten.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "command_center.manage");
  const orgId = scopeOrgId(actor);
  const issue = await getIssueOr404(params.id);
  assertIssueInScope(orgId, issue);

  const body = (await req.json()) as { to_status?: string; note?: string };
  if (!body.to_status) return errorResponse(400, "INVALID_BODY", "to_status is required");

  const allowed = ISSUE_TRANSITIONS[issue.status];
  if (!allowed || !allowed.has(body.to_status)) {
    return errorResponse(409, "INVALID_TRANSITION", `Cannot move an issue from ${issue.status} to ${body.to_status}. Allowed: ${allowed ? Array.from(allowed).join(", ") : "none"}.`);
  }

  const now = nowIso();
  const resolvedAt = body.to_status === "RESOLVED" ? now : issue.resolved_at;
  const closedAt = body.to_status === "CLOSED" ? now : issue.closed_at;
  await db.sql`
    UPDATE operational_issues
    SET status = ${body.to_status}, resolved_at = ${resolvedAt}, closed_at = ${closedAt}, updated_at = ${now}, updated_by = ${actor.id}
    WHERE id = ${issue.id}
  `;
  await writeIssueStatusHistory(issue.id, issue.status, body.to_status, body.note ?? null, actor.id);

  const rows = await db.sql<OperationalIssueRow>`SELECT * FROM operational_issues WHERE id = ${issue.id}`;
  return NextResponse.json(operationalIssueOut(rows[0]));
});
