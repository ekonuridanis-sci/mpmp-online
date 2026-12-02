import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { alertInvestigationOut, type AlertInvestigationRow } from "@/lib/server/serializers";
import { getAlertOr404, assertAlertInScope } from "@/lib/server/diagnostics-helpers";

async function getInvestigationOr404(id: string): Promise<AlertInvestigationRow> {
  const rows = await db.sql<AlertInvestigationRow>`SELECT * FROM alert_investigations WHERE id = ${id}`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Investigation not found");
  return row;
}

export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "alert.investigate");
  const investigation = await getInvestigationOr404(params.id);
  const alert = await getAlertOr404(investigation.alert_id);
  assertAlertInScope(scopeOrgId(actor), alert);

  const body = (await req.json()) as { note?: string; status?: string };
  const now = nowIso();
  await db.sql`
    UPDATE alert_investigations SET
      note = COALESCE(${body.note ?? null}, note),
      status = COALESCE(${body.status ?? null}, status),
      updated_at = ${now},
      updated_by = ${actor.id}
    WHERE id = ${investigation.id}
  `;
  const updated = await getInvestigationOr404(investigation.id);
  return NextResponse.json(alertInvestigationOut(updated));
});
