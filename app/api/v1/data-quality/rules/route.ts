import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { dataQualityRuleOut, type DataQualityRuleRow } from "@/lib/server/serializers";
import { DATA_QUALITY_CHECK_TYPES } from "@/lib/server/historian-helpers";

// Security fix (batch 17): this GET returned EVERY organization's data
// quality rules to anyone holding historian.view, with no scoping at
// all -- unlike every other "org-owned or global" resource in this
// codebase (fuel_types, emission_factors, ...), which all filter by
// `organization_id = orgId OR organization_id IS NULL`. Fixed to match
// that same convention (data_quality_rules.organization_id is nullable =
// a global rule, per this table's own migration header).
export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "historian.view");
  const orgId = scopeOrgId(user);
  const rows = orgId
    ? await db.sql<DataQualityRuleRow>`SELECT * FROM data_quality_rules WHERE (organization_id = ${orgId} OR organization_id IS NULL) ORDER BY created_at DESC`
    : await db.sql<DataQualityRuleRow>`SELECT * FROM data_quality_rules ORDER BY created_at DESC`;
  return NextResponse.json(rows.map(dataQualityRuleOut));
});

// Rule scoping is deliberately "this type/parameter or global", not a
// richer precedence hierarchy -- see the migration header.
//
// Security fix (batch 17): a non-SUPER_ADMIN holding historian.manage
// (e.g. an ENGINEER) could previously pass ANY organization_id in the
// body -- including another organization's id, or omitting it entirely
// to silently create a GLOBAL rule affecting every tenant's data quality
// scoring. Fixed the same way every other org-scoped POST route in this
// codebase handles it (see e.g. POST /users, POST /fuel-types): a
// non-SUPER_ADMIN is always forced to their own organization_id; only a
// SUPER_ADMIN may set another org's id or create a genuinely global rule.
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

  const isSuperAdmin = actor.roles.includes("SUPER_ADMIN");
  const orgId = scopeOrgId(actor);
  if (!isSuperAdmin && body.organization_id && body.organization_id !== orgId) {
    throw new ApiError(403, "FORBIDDEN", "Cannot create a data quality rule for another organization");
  }
  const organizationId = isSuperAdmin ? (body.organization_id ?? null) : orgId;

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO data_quality_rules (id, organization_id, machine_type_id, parameter_definition_id, check_type, threshold_value, is_active, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${organizationId}, ${body.machine_type_id ?? null}, ${body.parameter_definition_id ?? null}, ${body.check_type}, ${body.threshold_value ?? null}, ${body.is_active ?? true}, false, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<DataQualityRuleRow>`SELECT * FROM data_quality_rules WHERE id = ${id}`;
  return NextResponse.json(dataQualityRuleOut(rows[0]), { status: 201 });
});
