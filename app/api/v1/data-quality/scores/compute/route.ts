import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { dataQualityScoreOut, type DataQualityScoreRow } from "@/lib/server/serializers";
import { getMachineOr404, assertMachineInScope } from "@/lib/server/diagnostics-helpers";
import { computeDataQualityScore } from "@/lib/server/historian-helpers";

// Append-only: a new compute never mutates an old score's number, only
// flips is_latest. A NULL overall_score (INSUFFICIENT_DATA) is a real,
// honest outcome, never silently reported as 0.
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "historian.manage");
  const orgId = scopeOrgId(actor);
  const body = (await req.json()) as { machine_id?: string; period_start?: string; period_end?: string };
  if (!body.machine_id || !body.period_start || !body.period_end) {
    return errorResponse(400, "INVALID_BODY", "machine_id, period_start and period_end are required");
  }
  const machine = await getMachineOr404(body.machine_id);
  assertMachineInScope(orgId, machine);

  const { overallScore, dimensionScores, status } = await computeDataQualityScore(machine.id, body.period_start, body.period_end);

  const now = nowIso();
  await db.sql`UPDATE data_quality_scores SET is_latest = false WHERE machine_id = ${machine.id} AND is_latest = true`;
  const id = newId();
  await db.sql`
    INSERT INTO data_quality_scores (id, machine_id, period_start, period_end, overall_score, dimension_scores, status, is_latest, is_demo, created_at, created_by)
    VALUES (${id}, ${machine.id}, ${body.period_start}, ${body.period_end}, ${overallScore}, ${JSON.stringify(dimensionScores)}::jsonb, ${status}, true, false, ${now}, ${actor.id})
  `;
  const rows = await db.sql<DataQualityScoreRow>`SELECT * FROM data_quality_scores WHERE id = ${id}`;
  return NextResponse.json(dataQualityScoreOut(rows[0]), { status: 201 });
});
