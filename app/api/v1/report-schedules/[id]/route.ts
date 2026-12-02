import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { reportScheduleOut, type ReportScheduleRow } from "@/lib/server/serializers";
import { PERIOD_PRESETS, SCHEDULE_FREQUENCIES, computeNextRun, type ScheduleFrequency } from "@/lib/server/reporting-helpers";

async function getOr404(id: string): Promise<ReportScheduleRow> {
  const rows = await db.sql<ReportScheduleRow>`SELECT * FROM report_schedules WHERE id = ${id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Report schedule not found");
  return row;
}

function assertInScope(orgId: string | null, row: ReportScheduleRow) {
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Report schedule not found");
}

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "report.read");
  const row = await getOr404(params.id);
  assertInScope(scopeOrgId(user), row);
  return NextResponse.json(reportScheduleOut(row));
});

export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "report.schedule");
  const row = await getOr404(params.id);
  assertInScope(scopeOrgId(actor), row);
  const body = (await req.json()) as {
    name?: string;
    frequency?: string;
    period_preset?: string;
    format?: string;
    recipients?: string[];
    status?: string;
  };
  if (body.frequency !== undefined && !(SCHEDULE_FREQUENCIES as readonly string[]).includes(body.frequency)) {
    return errorResponse(400, "INVALID_BODY", `frequency must be one of ${SCHEDULE_FREQUENCIES.join(", ")}`);
  }
  if (body.period_preset !== undefined && !(PERIOD_PRESETS as readonly string[]).includes(body.period_preset)) {
    return errorResponse(400, "INVALID_BODY", `period_preset must be one of ${PERIOD_PRESETS.join(", ")}`);
  }
  const now = nowIso();
  const newFrequency = (body.frequency ?? row.frequency) as ScheduleFrequency;
  // Re-derive next_run whenever frequency changes -- same discipline the
  // original's update_schedule() applies, computed from last_run if the
  // schedule has already fired at least once, otherwise from now.
  const nextRun = body.frequency ? computeNextRun(newFrequency, row.last_run ? new Date(row.last_run) : new Date()) : null;
  await db.sql`
    UPDATE report_schedules SET
      name = COALESCE(${body.name ?? null}, name),
      frequency = COALESCE(${body.frequency ?? null}, frequency),
      period_preset = COALESCE(${body.period_preset ?? null}, period_preset),
      format = COALESCE(${body.format ?? null}, format),
      recipients = COALESCE(${body.recipients !== undefined ? JSON.stringify(body.recipients) : null}, recipients),
      status = COALESCE(${body.status ?? null}, status),
      next_run = COALESCE(${nextRun ? nextRun.toISOString() : null}, next_run),
      updated_at = ${now}, updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  const updated = await getOr404(row.id);
  return NextResponse.json(reportScheduleOut(updated));
});

export const DELETE = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "report.schedule");
  const row = await getOr404(params.id);
  assertInScope(scopeOrgId(actor), row);
  const now = nowIso();
  await db.sql`UPDATE report_schedules SET deleted_at = ${now}, status = 'PAUSED', updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.id}`;
  return new NextResponse(null, { status: 204 });
});
