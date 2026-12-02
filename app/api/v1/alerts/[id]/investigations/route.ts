import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { alertInvestigationOut, type AlertInvestigationRow } from "@/lib/server/serializers";
import { getAlertOr404, assertAlertInScope } from "@/lib/server/diagnostics-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "alert.read");
  const alert = await getAlertOr404(params.id);
  assertAlertInScope(scopeOrgId(user), alert);
  const rows = await db.sql<AlertInvestigationRow>`SELECT * FROM alert_investigations WHERE alert_id = ${alert.id} ORDER BY created_at DESC`;
  return NextResponse.json(rows.map(alertInvestigationOut));
});

// Deliberately its own status, independent of the alert's own status (an
// alert can be ACKNOWLEDGED while its investigation is still IN_PROGRESS).
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "alert.investigate");
  const alert = await getAlertOr404(params.id);
  assertAlertInScope(scopeOrgId(actor), alert);

  const body = (await req.json()) as { note?: string };
  if (!body.note) return errorResponse(400, "INVALID_BODY", "note is required");

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO alert_investigations (id, alert_id, note, status, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${alert.id}, ${body.note}, 'OPEN', ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<AlertInvestigationRow>`SELECT * FROM alert_investigations WHERE id = ${id}`;
  return NextResponse.json(alertInvestigationOut(rows[0]), { status: 201 });
});
