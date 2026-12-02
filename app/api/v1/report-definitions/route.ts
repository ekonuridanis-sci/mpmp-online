import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { reportDefinitionOut, type ReportDefinitionRow } from "@/lib/server/serializers";
import { PERIOD_PRESETS, REPORT_FORMATS, REPORT_TYPES, SCOPE_TYPES } from "@/lib/server/reporting-helpers";

// Platform-wide templates (organization_id IS NULL) plus this org's own --
// mirrors the condition_rules/machine_types "global catalogue" precedent.
export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "report.read");
  const orgId = scopeOrgId(user);
  const rows = orgId
    ? await db.sql<ReportDefinitionRow>`SELECT * FROM report_definitions WHERE (organization_id = ${orgId} OR organization_id IS NULL) AND deleted_at IS NULL ORDER BY report_name`
    : await db.sql<ReportDefinitionRow>`SELECT * FROM report_definitions WHERE deleted_at IS NULL ORDER BY report_name`;
  return NextResponse.json(rows.map(reportDefinitionOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "report.write");
  const body = (await req.json()) as {
    report_code?: string;
    report_name?: string;
    description?: string;
    report_type?: string;
    scope_type?: string;
    default_period?: string;
    default_format?: string;
    organization_id?: string;
  };
  if (!body.report_code || !body.report_name || !body.report_type || !body.scope_type || !body.default_period) {
    return errorResponse(400, "INVALID_BODY", "report_code, report_name, report_type, scope_type and default_period are required");
  }
  if (!(REPORT_TYPES as readonly string[]).includes(body.report_type)) return errorResponse(400, "INVALID_BODY", `report_type must be one of ${REPORT_TYPES.join(", ")}`);
  if (!(SCOPE_TYPES as readonly string[]).includes(body.scope_type)) return errorResponse(400, "INVALID_BODY", `scope_type must be one of ${SCOPE_TYPES.join(", ")}`);
  if (!(PERIOD_PRESETS as readonly string[]).includes(body.default_period)) return errorResponse(400, "INVALID_BODY", `default_period must be one of ${PERIOD_PRESETS.join(", ")}`);
  const defaultFormat = body.default_format ?? "XLSX";
  if (!(REPORT_FORMATS as readonly string[]).includes(defaultFormat)) return errorResponse(400, "INVALID_BODY", `default_format must be one of ${REPORT_FORMATS.join(", ")}`);

  const isSuperAdmin = actor.roles.includes("SUPER_ADMIN");
  const orgId = scopeOrgId(actor);
  let organizationId: string | null;
  if (isSuperAdmin) {
    // SUPER_ADMIN may create a platform-wide template (organization_id NULL) or scope one to a specific org.
    organizationId = body.organization_id ?? null;
  } else {
    if (body.organization_id && body.organization_id !== orgId) {
      throw new ApiError(403, "FORBIDDEN", "Cannot create a report definition outside your own organization");
    }
    organizationId = orgId as string;
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO report_definitions (id, report_code, report_name, description, report_type, scope_type, default_period, default_format, is_enabled, organization_id, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${body.report_code}, ${body.report_name}, ${body.description ?? null}, ${body.report_type}, ${body.scope_type}, ${body.default_period}, ${defaultFormat}, true, ${organizationId}, false, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<ReportDefinitionRow>`SELECT * FROM report_definitions WHERE id = ${id}`;
  return NextResponse.json(reportDefinitionOut(rows[0]), { status: 201 });
});
