import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { alertRuleOut, type AlertRuleRow } from "@/lib/server/serializers";

// alert_rules has no organization_id column in this ported schema (the
// trimmed STEP4-legacy shape) -- it is a single global rule catalogue,
// matching the original backend's own documented choice to reuse plain
// alert.read/alert.write/alert.delete permissions rather than a dedicated
// alert_rule.* permission or per-org scoping.
export const GET = withErrorHandling(async (req) => {
  await requirePermission(req, "alert.read");
  const rows = await db.sql<AlertRuleRow>`SELECT * FROM alert_rules ORDER BY name`;
  return NextResponse.json(rows.map(alertRuleOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "alert.write");
  const body = (await req.json()) as {
    code?: string;
    name?: string;
    kpi_code?: string;
    direction?: string;
    warning_threshold?: number;
    critical_threshold?: number;
  };
  if (!body.code || !body.name || !body.kpi_code || !body.direction) {
    return errorResponse(400, "INVALID_BODY", "code, name, kpi_code and direction are required");
  }
  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO alert_rules (id, code, name, kpi_code, direction, warning_threshold, critical_threshold, is_active, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${body.code}, ${body.name}, ${body.kpi_code}, ${body.direction}, ${body.warning_threshold ?? null}, ${body.critical_threshold ?? null}, true, false, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<AlertRuleRow>`SELECT * FROM alert_rules WHERE id = ${id}`;
  return NextResponse.json(alertRuleOut(rows[0]), { status: 201 });
});
