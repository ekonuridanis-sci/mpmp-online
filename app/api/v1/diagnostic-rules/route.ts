import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { diagnosticRuleOut, type DiagnosticRuleRow } from "@/lib/server/serializers";

// Diagnostic rules are a global, machine-type-scoped catalogue (no
// organization_id column -- same precedent as condition_rules): the same
// authored diagnostic knowledge applies to every organization's machines
// of a given type.
export const GET = withErrorHandling(async (req) => {
  await requirePermission(req, "diagnostic.read");
  const url = new URL(req.url);
  const machineTypeId = url.searchParams.get("machine_type_id");
  const rows = machineTypeId
    ? await db.sql<DiagnosticRuleRow>`SELECT * FROM diagnostic_rules WHERE machine_type_id = ${machineTypeId} AND deleted_at IS NULL ORDER BY name`
    : await db.sql<DiagnosticRuleRow>`SELECT * FROM diagnostic_rules WHERE deleted_at IS NULL ORDER BY name`;
  return NextResponse.json(rows.map(diagnosticRuleOut));
});

// `conditions` is authored as a JSON array, e.g.
// [{"type":"ALERT_OPEN","rule_code":"HIGH_STACK_TEMP"}]. Only ALERT_OPEN
// conditions are actually evaluated by this batch's POST
// /diagnostic-results -- see that route and the migration's deviation
// notes for why TREND conditions are accepted here (so the authored rule
// can still document them) but not evaluated.
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "diagnostic.write");
  const body = (await req.json()) as {
    code?: string;
    name?: string;
    machine_type_id?: string;
    description?: string;
    conditions?: unknown[];
    potential_causes?: string;
    recommended_inspections?: string;
    base_confidence?: number;
    severity_points?: number;
    support_points_per_condition?: number;
    persistence_points_per_hour?: number;
    recurrence_points?: number;
  };
  if (
    !body.code || !body.name || !body.machine_type_id || !Array.isArray(body.conditions) || body.conditions.length === 0 ||
    !body.potential_causes || !body.recommended_inspections || body.base_confidence === undefined
  ) {
    return errorResponse(
      400, "INVALID_BODY",
      "code, name, machine_type_id, conditions (non-empty array), potential_causes, recommended_inspections and base_confidence are required"
    );
  }
  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO diagnostic_rules (
      id, code, name, machine_type_id, description, conditions, potential_causes, recommended_inspections,
      base_confidence, severity_points, support_points_per_condition, persistence_points_per_hour, recurrence_points,
      is_enabled, is_demo, created_at, updated_at, created_by, updated_by
    ) VALUES (
      ${id}, ${body.code}, ${body.name}, ${body.machine_type_id}, ${body.description ?? null}, ${JSON.stringify(body.conditions)},
      ${body.potential_causes}, ${body.recommended_inspections}, ${body.base_confidence}, ${body.severity_points ?? 0},
      ${body.support_points_per_condition ?? 0}, ${body.persistence_points_per_hour ?? 0}, ${body.recurrence_points ?? 0},
      true, false, ${now}, ${now}, ${actor.id}, ${actor.id}
    )
  `;
  const rows = await db.sql<DiagnosticRuleRow>`SELECT * FROM diagnostic_rules WHERE id = ${id}`;
  return NextResponse.json(diagnosticRuleOut(rows[0]), { status: 201 });
});
