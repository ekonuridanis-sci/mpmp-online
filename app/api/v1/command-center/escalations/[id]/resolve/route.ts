import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db, nowIso } from "@/lib/server/db";
import { escalationEventOut, type EscalationEventRow } from "@/lib/server/serializers";

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "command_center.manage");
  const orgId = scopeOrgId(actor);
  const rows = await db.sql<EscalationEventRow>`SELECT * FROM escalation_events WHERE id = ${params.id}`;
  const event = rows[0];
  if (!event) return errorResponse(404, "NOT_FOUND", "Escalation event not found");
  if (orgId !== null && event.organization_id !== orgId) return errorResponse(404, "NOT_FOUND", "Escalation event not found");
  if (event.resolved_at) return errorResponse(409, "ALREADY_RESOLVED", "This escalation event is already resolved.");

  const body = (await req.json().catch(() => ({}))) as { resolution_note?: string };
  const now = nowIso();
  await db.sql`
    UPDATE escalation_events SET resolved_at = ${now}, resolved_by = ${actor.id}, resolution_note = ${body.resolution_note ?? null}, updated_at = ${now}
    WHERE id = ${event.id}
  `;
  const updated = await db.sql<EscalationEventRow>`SELECT * FROM escalation_events WHERE id = ${event.id}`;
  return NextResponse.json(escalationEventOut(updated[0]));
});
