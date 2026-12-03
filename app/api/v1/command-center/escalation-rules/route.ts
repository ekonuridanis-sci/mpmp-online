import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db, newId, nowIso } from "@/lib/server/db";
import { escalationRuleOut, type EscalationRuleRow } from "@/lib/server/serializers";
import { ESCALATION_TRIGGER_TYPES } from "@/lib/server/escalation-helpers";

export const GET = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "command_center.view");
  const orgId = scopeOrgId(actor);
  const rows = orgId
    ? await db.sql<EscalationRuleRow>`SELECT * FROM escalation_rules WHERE organization_id = ${orgId} ORDER BY created_at ASC`
    : await db.sql<EscalationRuleRow>`SELECT * FROM escalation_rules ORDER BY created_at ASC`;
  return NextResponse.json(rows.map(escalationRuleOut));
});

// Escalation rules are org-level Command Center configuration, same
// permission as the health-weights PUT and issue management (batch 12).
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "command_center.manage");
  const orgId = scopeOrgId(actor);
  if (!orgId) return errorResponse(400, "ORG_REQUIRED", "A Super Admin must create escalation rules through an organization-scoped account.");

  const body = (await req.json()) as { trigger_type?: string; threshold_hours?: number; description?: string };
  if (!body.trigger_type || !(ESCALATION_TRIGGER_TYPES as readonly string[]).includes(body.trigger_type)) {
    return errorResponse(400, "INVALID_BODY", `trigger_type must be one of ${ESCALATION_TRIGGER_TYPES.join(", ")}`);
  }
  if (!body.threshold_hours || body.threshold_hours <= 0) {
    return errorResponse(400, "INVALID_BODY", "threshold_hours must be a positive integer");
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO escalation_rules (id, organization_id, trigger_type, threshold_hours, is_active, description, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${orgId}, ${body.trigger_type}, ${body.threshold_hours}, true, ${body.description ?? null}, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<EscalationRuleRow>`SELECT * FROM escalation_rules WHERE id = ${id}`;
  return NextResponse.json(escalationRuleOut(rows[0]), { status: 201 });
});
