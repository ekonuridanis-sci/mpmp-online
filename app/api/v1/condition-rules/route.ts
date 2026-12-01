import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { conditionRuleOut, type ConditionRuleRow } from "@/lib/server/serializers";

// Condition rules are a global, machine-type-scoped catalogue (no
// organization_id column -- see the migration's deviation notes): any
// machine of a given type is evaluated against the same rule set.
export const GET = withErrorHandling(async (req) => {
  await requirePermission(req, "condition.view");
  const url = new URL(req.url);
  const machineTypeId = url.searchParams.get("machine_type_id");
  const rows = machineTypeId
    ? await db.sql<ConditionRuleRow>`SELECT * FROM condition_rules WHERE machine_type_id = ${machineTypeId} AND deleted_at IS NULL ORDER BY name`
    : await db.sql<ConditionRuleRow>`SELECT * FROM condition_rules WHERE deleted_at IS NULL ORDER BY name`;
  return NextResponse.json(rows.map(conditionRuleOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "condition.write");
  const body = (await req.json()) as {
    code?: string;
    name?: string;
    machine_type_id?: string;
    target_code?: string;
    rule_type?: string;
    warning_threshold?: number;
    critical_threshold?: number;
    resulting_status?: string;
    alert_severity?: string;
  };
  if (!body.code || !body.name || !body.machine_type_id || !body.target_code || !body.rule_type || !body.resulting_status || !body.alert_severity) {
    return errorResponse(400, "INVALID_BODY", "code, name, machine_type_id, target_code, rule_type, resulting_status and alert_severity are required");
  }
  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO condition_rules (id, code, name, machine_type_id, target_code, rule_type, warning_threshold, critical_threshold, resulting_status, alert_severity, is_enabled, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${body.code}, ${body.name}, ${body.machine_type_id}, ${body.target_code}, ${body.rule_type}, ${body.warning_threshold ?? null}, ${body.critical_threshold ?? null}, ${body.resulting_status}, ${body.alert_severity}, true, false, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<ConditionRuleRow>`SELECT * FROM condition_rules WHERE id = ${id}`;
  return NextResponse.json(conditionRuleOut(rows[0]), { status: 201 });
});
