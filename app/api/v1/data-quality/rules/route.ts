import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { dataQualityRuleOut, type DataQualityRuleRow } from "@/lib/server/serializers";
import { DATA_QUALITY_CHECK_TYPES } from "@/lib/server/historian-helpers";

export const GET = withErrorHandling(async (req) => {
  await requirePermission(req, "historian.view");
  const rows = await db.sql<DataQualityRuleRow>`SELECT * FROM data_quality_rules ORDER BY created_at DESC`;
  return NextResponse.json(rows.map(dataQualityRuleOut));
});

// Rule scoping is deliberately "this type/parameter or global", not a
// richer precedence hierarchy -- see the migration header.
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "historian.manage");
  const body = (await req.json()) as {
    organization_id?: string; machine_type_id?: string; parameter_definition_id?: string;
    check_type?: string; threshold_value?: number; is_active?: boolean;
  };
  if (!body.check_type) return errorResponse(400, "INVALID_BODY", "check_type is required");
  if (!(DATA_QUALITY_CHECK_TYPES as readonly string[]).includes(body.check_type)) {
    return errorResponse(400, "INVALID_BODY", `check_type must be one of ${DATA_QUALITY_CHECK_TYPES.join(", ")}`);
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO data_quality_rules (id, organization_id, machine_type_id, parameter_definition_id, check_type, threshold_value, is_active, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${body.organization_id ?? null}, ${body.machine_type_id ?? null}, ${body.parameter_definition_id ?? null}, ${body.check_type}, ${body.threshold_value ?? null}, ${body.is_active ?? true}, false, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<DataQualityRuleRow>`SELECT * FROM data_quality_rules WHERE id = ${id}`;
  return NextResponse.json(dataQualityRuleOut(rows[0]), { status: 201 });
});
