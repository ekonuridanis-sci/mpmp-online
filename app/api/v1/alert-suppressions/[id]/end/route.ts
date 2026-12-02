import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { alertSuppressionOut, type AlertSuppressionRow } from "@/lib/server/serializers";
import { writeMachineEvent } from "@/lib/server/diagnostics-helpers";

async function getSuppressionOr404(id: string): Promise<AlertSuppressionRow> {
  const rows = await db.sql<AlertSuppressionRow>`SELECT * FROM alert_suppressions WHERE id = ${id}`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Suppression not found");
  return row;
}

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "suppression.write");
  const row = await getSuppressionOr404(params.id);
  const orgId = scopeOrgId(actor);
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Suppression not found");
  if (row.ended_early_at) throw new ApiError(409, "ALREADY_ENDED", "This suppression has already been ended");

  const now = nowIso();
  await db.sql`UPDATE alert_suppressions SET ended_early_at = ${now}, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.id}`;
  if (row.machine_id && row.reason === "MAINTENANCE") {
    await db.sql`UPDATE machines SET status = 'OPERATING', updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.machine_id} AND status = 'MAINTENANCE'`;
    await writeMachineEvent({
      machineId: row.machine_id, organizationId: row.organization_id, eventType: "SUPPRESSION_ENDED",
      title: `Suppression ended (${row.reason})`, data: { scope: row.scope, reason: row.reason },
    });
  }
  const updated = await getSuppressionOr404(row.id);
  return NextResponse.json(alertSuppressionOut(updated));
});
