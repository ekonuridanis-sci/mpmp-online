import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db, newId, nowIso } from "@/lib/server/db";
import { decisionCaseOut, type DecisionCaseRow } from "@/lib/server/serializers";
import { writeCaseStatusHistory } from "@/lib/server/decision-helpers";
import { scopedMachineOr404 } from "@/lib/server/analytics-helpers";
import { getIssueOr404, assertIssueInScope } from "@/lib/server/command-center-helpers";

// GET: filtered list of Decision Cases in the caller's scope.
export const GET = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "command_center.view");
  const orgId = scopeOrgId(actor);
  const url = new URL(req.url);
  const machineId = url.searchParams.get("machine_id");
  const status = url.searchParams.get("status");
  const operationalIssueId = url.searchParams.get("operational_issue_id");

  const conditions: string[] = [];
  const params: string[] = [];
  if (orgId) { params.push(orgId); conditions.push(`organization_id = $${params.length}`); }
  if (machineId) { params.push(machineId); conditions.push(`machine_id = $${params.length}`); }
  if (status) { params.push(status); conditions.push(`status = $${params.length}`); }
  if (operationalIssueId) { params.push(operationalIssueId); conditions.push(`operational_issue_id = $${params.length}`); }

  const rows = (await db.sql.unsafe(`
    SELECT * FROM decision_cases
    ${conditions.length > 0 ? "WHERE " + conditions.join(" AND ") : ""}
    ORDER BY created_at DESC
    LIMIT 200
  `, params)) as unknown as DecisionCaseRow[];

  return NextResponse.json(rows.map(decisionCaseOut));
});

// POST: open a new Decision Case -- either standalone (machine_id given
// directly) or anchored to an existing Operational Issue
// (operational_issue_id given; machine_id/organization_id are then taken
// from the issue, and a mismatched explicit machine_id is rejected rather
// than silently ignored).
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "decision_case.manage");
  const orgId = scopeOrgId(actor);
  const body = (await req.json()) as { machine_id?: string; operational_issue_id?: string; title?: string; description?: string };
  if (!body.title) return errorResponse(400, "INVALID_BODY", "title is required");

  let machineId = body.machine_id ?? null;
  let organizationId: string | null = null;

  if (body.operational_issue_id) {
    const issue = await getIssueOr404(body.operational_issue_id);
    assertIssueInScope(orgId, issue);
    if (machineId && machineId !== issue.machine_id) {
      return errorResponse(400, "INVALID_BODY", "machine_id does not match the linked Operational Issue's machine");
    }
    machineId = issue.machine_id;
    organizationId = issue.organization_id;
  }

  if (!machineId) return errorResponse(400, "INVALID_BODY", "machine_id (or operational_issue_id) is required");
  const machine = await scopedMachineOr404(machineId, orgId);
  organizationId = organizationId ?? machine.organization_id;

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO decision_cases (id, organization_id, machine_id, operational_issue_id, title, description, status, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${organizationId}, ${machine.id}, ${body.operational_issue_id ?? null}, ${body.title}, ${body.description ?? null}, 'DRAFT', ${machine.is_demo}, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  await writeCaseStatusHistory(id, null, "DRAFT", "Case opened.", actor.id);

  const rows = await db.sql<DecisionCaseRow>`SELECT * FROM decision_cases WHERE id = ${id}`;
  return NextResponse.json(decisionCaseOut(rows[0]), { status: 201 });
});
