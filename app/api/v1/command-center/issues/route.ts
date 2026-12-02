import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db, newId, nowIso } from "@/lib/server/db";
import { operationalIssueOut, type OperationalIssueRow } from "@/lib/server/serializers";
import { ISSUE_SEVERITIES, writeIssueStatusHistory } from "@/lib/server/command-center-helpers";
import { getMachineOr404, assertMachineInScope } from "@/lib/server/diagnostics-helpers";

// GET: filtered list of Operational Issues in the caller's scope.
export const GET = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "command_center.view");
  const orgId = scopeOrgId(actor);
  const url = new URL(req.url);
  const machineId = url.searchParams.get("machine_id");
  const status = url.searchParams.get("status");
  const severity = url.searchParams.get("severity");
  const priorityBand = url.searchParams.get("priority_band");

  const conditions: string[] = [];
  const params: string[] = [];
  if (orgId) { params.push(orgId); conditions.push(`organization_id = $${params.length}`); }
  if (machineId) { params.push(machineId); conditions.push(`machine_id = $${params.length}`); }
  if (status) { params.push(status); conditions.push(`status = $${params.length}`); }
  if (severity) { params.push(severity); conditions.push(`severity = $${params.length}`); }
  if (priorityBand) { params.push(priorityBand); conditions.push(`priority_band = $${params.length}`); }

  const rows = (await db.sql.unsafe(`
    SELECT * FROM operational_issues
    ${conditions.length > 0 ? "WHERE " + conditions.join(" AND ") : ""}
    ORDER BY priority_score DESC NULLS LAST, opened_at DESC
    LIMIT 200
  `, params)) as unknown as OperationalIssueRow[];

  return NextResponse.json(rows.map(operationalIssueOut));
});

// POST: manual issue creation (source_type=MANUAL). Auto-opened issues
// (ALERT/DIAGNOSTIC/FAILURE_EVENT) come from POST /sync instead.
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "command_center.manage");
  const orgId = scopeOrgId(actor);
  const body = (await req.json()) as { machine_id?: string; title?: string; description?: string; severity?: string };
  if (!body.machine_id || !body.title || !body.severity) {
    return errorResponse(400, "INVALID_BODY", "machine_id, title and severity are required");
  }
  if (!(ISSUE_SEVERITIES as readonly string[]).includes(body.severity)) {
    return errorResponse(400, "INVALID_BODY", `severity must be one of ${ISSUE_SEVERITIES.join(", ")}`);
  }
  const machine = await getMachineOr404(body.machine_id);
  assertMachineInScope(orgId, machine);

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO operational_issues (id, organization_id, machine_id, title, description, source_type, source_id, severity, status, opened_at, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${machine.organization_id}, ${machine.id}, ${body.title}, ${body.description ?? null}, 'MANUAL', NULL, ${body.severity}, 'OPEN', ${now}, false, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  await writeIssueStatusHistory(id, null, "OPEN", "Manually opened.", actor.id);

  const rows = await db.sql<OperationalIssueRow>`SELECT * FROM operational_issues WHERE id = ${id}`;
  return NextResponse.json(operationalIssueOut(rows[0]), { status: 201 });
});
