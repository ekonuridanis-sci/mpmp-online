import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { alertNotificationRuleOut, type AlertNotificationRuleRow } from "@/lib/server/serializers";

async function getRuleOr404(id: string): Promise<AlertNotificationRuleRow> {
  const rows = await db.sql<AlertNotificationRuleRow>`SELECT * FROM alert_notification_rules WHERE id = ${id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Notification rule not found");
  return row;
}

function assertInScope(orgId: string | null, row: AlertNotificationRuleRow) {
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Notification rule not found");
}

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "notification_rule.read");
  const row = await getRuleOr404(params.id);
  assertInScope(scopeOrgId(user), row);
  return NextResponse.json(alertNotificationRuleOut(row));
});

export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "notification_rule.write");
  const row = await getRuleOr404(params.id);
  assertInScope(scopeOrgId(actor), row);

  const body = (await req.json()) as { name?: string; minimum_severity?: string; recipients?: string[]; is_enabled?: boolean };
  const now = nowIso();
  await db.sql`
    UPDATE alert_notification_rules SET
      name = COALESCE(${body.name ?? null}, name),
      minimum_severity = COALESCE(${body.minimum_severity ?? null}, minimum_severity),
      recipients = COALESCE(${body.recipients ? JSON.stringify(body.recipients) : null}, recipients),
      is_enabled = COALESCE(${body.is_enabled ?? null}, is_enabled),
      updated_at = ${now},
      updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  const updated = await getRuleOr404(row.id);
  return NextResponse.json(alertNotificationRuleOut(updated));
});

export const DELETE = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "notification_rule.write");
  const row = await getRuleOr404(params.id);
  assertInScope(scopeOrgId(actor), row);
  const now = nowIso();
  await db.sql`UPDATE alert_notification_rules SET deleted_at = ${now}, is_enabled = false, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.id}`;
  return new NextResponse(null, { status: 204 });
});
