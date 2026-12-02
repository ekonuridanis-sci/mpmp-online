import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { reportArchiveOut, type ReportArchiveRow, type ReportDefinitionRow, type ReportScheduleRow } from "@/lib/server/serializers";
import { buildReportContent, computeNextRun, resolvePeriod, type PeriodPreset, type ReportType, type ScheduleFrequency, type ScopeType } from "@/lib/server/reporting-helpers";

async function getScheduleOr404(id: string): Promise<ReportScheduleRow> {
  const rows = await db.sql<ReportScheduleRow>`SELECT * FROM report_schedules WHERE id = ${id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Report schedule not found");
  return row;
}

// The ONLY real trigger in this codebase -- generates + archives a report
// immediately using the schedule's own definition/scope/period/format,
// then advances last_run/next_run. No email is ever sent (recipients are
// stored, never delivered -- see the migration file's disclosed deviation
// #7), exactly matching the original's own documented limitation.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "report.schedule");
  const schedule = await getScheduleOr404(params.id);
  const orgId = scopeOrgId(actor);
  if (orgId !== null && schedule.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Report schedule not found");

  const defRows = await db.sql<ReportDefinitionRow>`SELECT * FROM report_definitions WHERE id = ${schedule.report_definition_id}`;
  const definition = defRows[0];
  if (!definition) throw new ApiError(404, "NOT_FOUND", "Report definition not found");

  const { start, end } = resolvePeriod(schedule.period_preset as PeriodPreset);
  const id = newId();
  const now = nowIso();

  try {
    const content = await buildReportContent(
      definition.report_type as ReportType,
      { scopeType: schedule.scope_type as ScopeType, organizationId: schedule.organization_id, machineId: schedule.machine_id },
      start,
      end
    );
    await db.sql`
      INSERT INTO report_archives (id, report_definition_id, report_type, scope_type, organization_id, machine_id, period_preset, period_start, period_end, content, status, report_version, generated_at, generated_by)
      VALUES (${id}, ${definition.id}, ${definition.report_type}, ${schedule.scope_type}, ${schedule.organization_id}, ${schedule.machine_id}, ${schedule.period_preset}, ${start}, ${end}, ${JSON.stringify(content)}, 'COMPLETED', 1, ${now}, ${actor.id})
    `;
  } catch (e) {
    const message = e instanceof ApiError ? e.message : e instanceof Error ? e.message : "Report generation failed";
    await db.sql`
      INSERT INTO report_archives (id, report_definition_id, report_type, scope_type, organization_id, machine_id, period_preset, period_start, period_end, content, status, error_message, report_version, generated_at, generated_by)
      VALUES (${id}, ${definition.id}, ${definition.report_type}, ${schedule.scope_type}, ${schedule.organization_id}, ${schedule.machine_id}, ${schedule.period_preset}, ${start}, ${end}, '{}', 'FAILED', ${message}, 1, ${now}, ${actor.id})
    `;
  }

  const nextRun = computeNextRun(schedule.frequency as ScheduleFrequency, new Date());
  await db.sql`UPDATE report_schedules SET last_run = ${now}, next_run = ${nextRun.toISOString()}, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${schedule.id}`;

  const rows = await db.sql<ReportArchiveRow>`SELECT * FROM report_archives WHERE id = ${id}`;
  return NextResponse.json(reportArchiveOut(rows[0]), { status: 201 });
});
