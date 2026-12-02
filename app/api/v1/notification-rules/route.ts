import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { alertNotificationRuleOut, type AlertNotificationRuleRow } from "@/lib/server/serializers";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "notification_rule.read");
  const orgId = scopeOrgId(user);
  const rows = orgId
    ? await db.sql<AlertNotificationRuleRow>`SELECT * FROM alert_notification_rules WHERE organization_id = ${orgId} AND deleted_at IS NULL ORDER BY name`
    : await db.sql<AlertNotificationRuleRow>`SELECT * FROM alert_notification_rules WHERE deleted_at IS NULL ORDER BY name`;
  return NextResponse.json(rows.map(alertNotificationRuleOut));
});

// Config only -- no SMTP/SMS/push/webhook sender exists anywhere in this
// ported platform (same as the original's own disclosed stance). Creating
// a rule here records who/what channel/what severity would be notified;
// it never actually sends anything.
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "notification_rule.write");
  const body = (await req.json()) as {
    name?: string;
    organization_id?: string;
    machine_id?: string;
    minimum_severity?: string;
    channel?: string;
    recipients?: string[];
    escalation_delay_minutes?: number;
  };
  if (!body.name || !body.minimum_severity || !body.channel || !Array.isArray(body.recipients) || body.recipients.length === 0) {
    return errorResponse(400, "INVALID_BODY", "name, minimum_severity, channel and a non-empty recipients list are required");
  }

  const isSuperAdmin = actor.roles.includes("SUPER_ADMIN");
  const orgId = scopeOrgId(actor);
  let organizationId: string;
  if (isSuperAdmin) {
    if (!body.organization_id) return errorResponse(400, "INVALID_BODY", "organization_id is required");
    organizationId = body.organization_id;
  } else {
    if (body.organization_id && body.organization_id !== orgId) {
      throw new ApiError(403, "FORBIDDEN", "Cannot create a notification rule outside your own organization");
    }
    organizationId = orgId as string;
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO alert_notification_rules (id, name, organization_id, machine_id, minimum_severity, channel, recipients, escalation_delay_minutes, is_enabled, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${body.name}, ${organizationId}, ${body.machine_id ?? null}, ${body.minimum_severity}, ${body.channel}, ${JSON.stringify(body.recipients)}, ${body.escalation_delay_minutes ?? null}, true, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<AlertNotificationRuleRow>`SELECT * FROM alert_notification_rules WHERE id = ${id}`;
  return NextResponse.json(alertNotificationRuleOut(rows[0]), { status: 201 });
});
