import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { reportDefinitionOut, type ReportDefinitionRow } from "@/lib/server/serializers";
import { PERIOD_PRESETS, REPORT_FORMATS } from "@/lib/server/reporting-helpers";

async function getOr404(id: string): Promise<ReportDefinitionRow> {
  const rows = await db.sql<ReportDefinitionRow>`SELECT * FROM report_definitions WHERE id = ${id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Report definition not found");
  return row;
}

function assertInScope(orgId: string | null, row: ReportDefinitionRow) {
  if (orgId !== null && row.organization_id !== null && row.organization_id !== orgId) {
    throw new ApiError(404, "NOT_FOUND", "Report definition not found");
  }
}

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "report.read");
  const row = await getOr404(params.id);
  assertInScope(scopeOrgId(user), row);
  return NextResponse.json(reportDefinitionOut(row));
});

export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "report.write");
  const row = await getOr404(params.id);
  assertInScope(scopeOrgId(actor), row);
  const body = (await req.json()) as {
    report_name?: string;
    description?: string;
    default_period?: string;
    default_format?: string;
    is_enabled?: boolean;
  };
  if (body.default_period !== undefined && !(PERIOD_PRESETS as readonly string[]).includes(body.default_period)) {
    return errorResponse(400, "INVALID_BODY", `default_period must be one of ${PERIOD_PRESETS.join(", ")}`);
  }
  if (body.default_format !== undefined && !(REPORT_FORMATS as readonly string[]).includes(body.default_format)) {
    return errorResponse(400, "INVALID_BODY", `default_format must be one of ${REPORT_FORMATS.join(", ")}`);
  }
  const now = nowIso();
  await db.sql`
    UPDATE report_definitions SET
      report_name = COALESCE(${body.report_name ?? null}, report_name),
      description = COALESCE(${body.description ?? null}, description),
      default_period = COALESCE(${body.default_period ?? null}, default_period),
      default_format = COALESCE(${body.default_format ?? null}, default_format),
      is_enabled = COALESCE(${body.is_enabled ?? null}, is_enabled),
      updated_at = ${now}, updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  const updated = await getOr404(row.id);
  return NextResponse.json(reportDefinitionOut(updated));
});

export const DELETE = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "report.delete");
  const row = await getOr404(params.id);
  assertInScope(scopeOrgId(actor), row);
  const now = nowIso();
  await db.sql`UPDATE report_definitions SET deleted_at = ${now}, is_enabled = false, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.id}`;
  return new NextResponse(null, { status: 204 });
});
