import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { reportScheduleOut, type ReportDefinitionRow, type ReportScheduleRow } from "@/lib/server/serializers";
import { PERIOD_PRESETS, SCHEDULE_FREQUENCIES, SCOPE_TYPES, computeNextRun, type ScheduleFrequency } from "@/lib/server/reporting-helpers";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "report.read");
  const orgId = scopeOrgId(user);
  const rows = orgId
    ? await db.sql<ReportScheduleRow>`SELECT * FROM report_schedules WHERE organization_id = ${orgId} AND deleted_at IS NULL ORDER BY name`
    : await db.sql<ReportScheduleRow>`SELECT * FROM report_schedules WHERE deleted_at IS NULL ORDER BY name`;
  return NextResponse.json(rows.map(reportScheduleOut));
});

// CRUD + next_run/last_run bookkeeping ONLY -- there is no background
// worker anywhere in this codebase that reads this table and fires on its
// own (see the migration file's disclosed deviation #8, matching the
// original's own documented limitation). POST .../run-now is the only
// thing that actually generates a report from a schedule.
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "report.schedule");
  const body = (await req.json()) as {
    report_definition_id?: string;
    name?: string;
    frequency?: string;
    period_preset?: string;
    format?: string;
    recipients?: string[];
    scope_type?: string;
    machine_id?: string;
    organization_id?: string;
  };
  if (!body.report_definition_id || !body.name || !body.frequency || !body.period_preset || !body.scope_type) {
    return errorResponse(400, "INVALID_BODY", "report_definition_id, name, frequency, period_preset and scope_type are required");
  }
  if (!(SCHEDULE_FREQUENCIES as readonly string[]).includes(body.frequency)) return errorResponse(400, "INVALID_BODY", `frequency must be one of ${SCHEDULE_FREQUENCIES.join(", ")}`);
  if (!(PERIOD_PRESETS as readonly string[]).includes(body.period_preset)) return errorResponse(400, "INVALID_BODY", `period_preset must be one of ${PERIOD_PRESETS.join(", ")}`);
  if (!(SCOPE_TYPES as readonly string[]).includes(body.scope_type)) return errorResponse(400, "INVALID_BODY", `scope_type must be one of ${SCOPE_TYPES.join(", ")}`);
  if (body.scope_type === "MACHINE" && !body.machine_id) return errorResponse(400, "INVALID_BODY", "machine_id is required when scope_type is MACHINE");

  const defRows = await db.sql<ReportDefinitionRow>`SELECT * FROM report_definitions WHERE id = ${body.report_definition_id} AND deleted_at IS NULL`;
  const definition = defRows[0];
  if (!definition) throw new ApiError(404, "NOT_FOUND", "Report definition not found");

  const isSuperAdmin = actor.roles.includes("SUPER_ADMIN");
  const orgId = scopeOrgId(actor);
  let organizationId: string;
  if (isSuperAdmin) {
    if (!body.organization_id) return errorResponse(400, "INVALID_BODY", "organization_id is required");
    organizationId = body.organization_id;
  } else {
    if (body.organization_id && body.organization_id !== orgId) {
      throw new ApiError(403, "FORBIDDEN", "Cannot create a report schedule outside your own organization");
    }
    organizationId = orgId as string;
  }

  const id = newId();
  const now = nowIso();
  const nextRun = computeNextRun(body.frequency as ScheduleFrequency, new Date());
  await db.sql`
    INSERT INTO report_schedules (id, report_definition_id, name, frequency, period_preset, format, recipients, scope_type, machine_id, organization_id, status, next_run, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${definition.id}, ${body.name}, ${body.frequency}, ${body.period_preset}, ${body.format ?? definition.default_format}, ${JSON.stringify(body.recipients ?? [])}, ${body.scope_type}, ${body.machine_id ?? null}, ${organizationId}, 'ACTIVE', ${nextRun.toISOString()}, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<ReportScheduleRow>`SELECT * FROM report_schedules WHERE id = ${id}`;
  return NextResponse.json(reportScheduleOut(rows[0]), { status: 201 });
});
