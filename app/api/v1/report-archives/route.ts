import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { reportArchiveOut, type ReportArchiveRow, type ReportDefinitionRow } from "@/lib/server/serializers";
import {
  PERIOD_PRESETS,
  REPORT_TYPES,
  SCOPE_TYPES,
  buildReportContent,
  resolvePeriod,
  type PeriodPreset,
  type ReportType,
  type ScopeType,
} from "@/lib/server/reporting-helpers";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "report.read");
  const orgId = scopeOrgId(user);
  const { searchParams } = new URL(req.url);
  const reportType = searchParams.get("report_type");
  const status = searchParams.get("status");
  const latestOnly = searchParams.get("latest_only") !== "false";
  const limit = Math.min(parseInt(searchParams.get("limit") ?? "100", 10) || 100, 500);

  const rows = await db.sql<ReportArchiveRow>`
    SELECT * FROM report_archives
    WHERE (${orgId}::uuid IS NULL OR organization_id = ${orgId})
      AND (${reportType}::text IS NULL OR report_type = ${reportType})
      AND (${status}::text IS NULL OR status = ${status})
      AND (${latestOnly} = false OR superseded_by_id IS NULL)
    ORDER BY generated_at DESC
    LIMIT ${limit}
  `;
  return NextResponse.json(rows.map((r) => reportArchiveOut(r, false)));
});

// Generates a report RIGHT NOW, synchronously, within this one request --
// there is no background job queue in this platform, so every archive goes
// straight to COMPLETED or FAILED (see the migration file's disclosed
// deviation #9). The dataset is built fresh from this platform's own
// tables (never a stub), then stored as-is in report_archives.content;
// the download route renders it into XLSX/CSV from that stored content on
// request, never by re-querying live data.
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "report.write");
  const body = (await req.json()) as {
    report_definition_id?: string;
    report_type?: string;
    scope_type?: string;
    machine_id?: string;
    organization_id?: string;
    period_preset?: string;
  };

  const isSuperAdmin = actor.roles.includes("SUPER_ADMIN");
  const userOrgId = scopeOrgId(actor);

  let definition: ReportDefinitionRow | null = null;
  if (body.report_definition_id) {
    const defRows = await db.sql<ReportDefinitionRow>`SELECT * FROM report_definitions WHERE id = ${body.report_definition_id} AND deleted_at IS NULL`;
    definition = defRows[0] ?? null;
    if (!definition) throw new ApiError(404, "NOT_FOUND", "Report definition not found");
    if (userOrgId !== null && definition.organization_id !== null && definition.organization_id !== userOrgId) {
      throw new ApiError(404, "NOT_FOUND", "Report definition not found");
    }
    if (!definition.is_enabled) throw new ApiError(409, "DEFINITION_DISABLED", "This report definition is disabled");
  }

  const reportType = (body.report_type ?? definition?.report_type) as ReportType | undefined;
  const scopeType = (body.scope_type ?? definition?.scope_type) as ScopeType | undefined;
  const periodPreset = (body.period_preset ?? definition?.default_period) as PeriodPreset | undefined;
  if (!reportType || !scopeType || !periodPreset) {
    return errorResponse(400, "INVALID_BODY", "report_type, scope_type and period_preset are required (directly, or via report_definition_id)");
  }
  if (!(REPORT_TYPES as readonly string[]).includes(reportType)) return errorResponse(400, "INVALID_BODY", `report_type must be one of ${REPORT_TYPES.join(", ")}`);
  if (!(SCOPE_TYPES as readonly string[]).includes(scopeType)) return errorResponse(400, "INVALID_BODY", `scope_type must be one of ${SCOPE_TYPES.join(", ")}`);
  if (!(PERIOD_PRESETS as readonly string[]).includes(periodPreset)) return errorResponse(400, "INVALID_BODY", `period_preset must be one of ${PERIOD_PRESETS.join(", ")}`);

  let organizationId: string | null;
  if (isSuperAdmin) {
    organizationId = body.organization_id ?? null;
  } else {
    if (body.organization_id && body.organization_id !== userOrgId) {
      throw new ApiError(403, "FORBIDDEN", "Cannot generate a report outside your own organization");
    }
    organizationId = userOrgId;
  }
  if (scopeType === "MACHINE" && !body.machine_id) {
    return errorResponse(400, "INVALID_BODY", "machine_id is required when scope_type is MACHINE");
  }

  const { start, end } = resolvePeriod(periodPreset);
  const id = newId();
  const now = nowIso();

  try {
    const content = await buildReportContent(reportType, { scopeType, organizationId, machineId: body.machine_id ?? null }, start, end);
    await db.sql`
      INSERT INTO report_archives (id, report_definition_id, report_type, scope_type, organization_id, machine_id, period_preset, period_start, period_end, content, status, report_version, generated_at, generated_by)
      VALUES (${id}, ${definition?.id ?? null}, ${reportType}, ${scopeType}, ${organizationId}, ${body.machine_id ?? null}, ${periodPreset}, ${start}, ${end}, ${JSON.stringify(content)}, 'COMPLETED', 1, ${now}, ${actor.id})
    `;
  } catch (e) {
    const message = e instanceof ApiError ? e.message : e instanceof Error ? e.message : "Report generation failed";
    await db.sql`
      INSERT INTO report_archives (id, report_definition_id, report_type, scope_type, organization_id, machine_id, period_preset, period_start, period_end, content, status, error_message, report_version, generated_at, generated_by)
      VALUES (${id}, ${definition?.id ?? null}, ${reportType}, ${scopeType}, ${organizationId}, ${body.machine_id ?? null}, ${periodPreset}, ${start}, ${end}, '{}', 'FAILED', ${message}, 1, ${now}, ${actor.id})
    `;
  }

  const rows = await db.sql<ReportArchiveRow>`SELECT * FROM report_archives WHERE id = ${id}`;
  return NextResponse.json(reportArchiveOut(rows[0]), { status: 201 });
});
