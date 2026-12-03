import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db, nowIso } from "@/lib/server/db";
import { escalationRuleOut, type EscalationRuleRow } from "@/lib/server/serializers";

export const PUT = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "command_center.manage");
  const orgId = scopeOrgId(actor);
  const rows = await db.sql<EscalationRuleRow>`SELECT * FROM escalation_rules WHERE id = ${params.id}`;
  const rule = rows[0];
  if (!rule) return errorResponse(404, "NOT_FOUND", "Escalation rule not found");
  if (orgId !== null && rule.organization_id !== orgId) return errorResponse(404, "NOT_FOUND", "Escalation rule not found");

  const body = (await req.json()) as { threshold_hours?: number; is_active?: boolean; description?: string | null };
  const now = nowIso();
  await db.sql`
    UPDATE escalation_rules
    SET threshold_hours = ${body.threshold_hours ?? rule.threshold_hours},
        is_active = ${body.is_active !== undefined ? body.is_active : rule.is_active},
        description = ${body.description !== undefined ? body.description : rule.description},
        updated_at = ${now}, updated_by = ${actor.id}
    WHERE id = ${rule.id}
  `;
  const updated = await db.sql<EscalationRuleRow>`SELECT * FROM escalation_rules WHERE id = ${rule.id}`;
  return NextResponse.json(escalationRuleOut(updated[0]));
});
