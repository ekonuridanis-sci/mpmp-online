import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { db } from "@/lib/server/db";
import type { OperationalIssueRow } from "@/lib/server/serializers";
import { computeIssuePriority, persistIssuePriority } from "@/lib/server/command-center-helpers";

// Batch run of the Decision Priority Engine across every non-terminal
// issue in scope (CLOSED/DISMISSED issues are never re-prioritized).
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "command_center.manage");
  const orgId = scopeOrgId(actor);
  const body = (await req.json().catch(() => ({}))) as { machine_id?: string };

  const conditions: string[] = ["status NOT IN ('CLOSED', 'DISMISSED')"];
  const params: string[] = [];
  if (orgId) { params.push(orgId); conditions.push(`organization_id = $${params.length}`); }
  if (body.machine_id) { params.push(body.machine_id); conditions.push(`machine_id = $${params.length}`); }

  const rows = (await db.sql.unsafe(`SELECT * FROM operational_issues WHERE ${conditions.join(" AND ")}`, params)) as unknown as OperationalIssueRow[];

  let processed = 0;
  for (const issue of rows) {
    const result = await computeIssuePriority(issue);
    await persistIssuePriority(issue.id, result);
    processed++;
  }
  return NextResponse.json({ processed });
});
