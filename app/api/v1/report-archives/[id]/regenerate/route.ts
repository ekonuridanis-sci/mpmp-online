import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { reportArchiveOut, type ReportArchiveRow } from "@/lib/server/serializers";
import { assertReportArchiveInScope, buildReportContent, getReportArchiveOr404, resolvePeriod, type PeriodPreset, type ReportType, type ScopeType } from "@/lib/server/reporting-helpers";

// Mirrors the original: a new row is ALWAYS inserted (report_version + 1),
// regenerated_from_id points back at this one, and this row's
// superseded_by_id is set forward -- the prior row is never edited.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "report.write");
  const prior = await getReportArchiveOr404(params.id);
  assertReportArchiveInScope(scopeOrgId(actor), prior);
  if (prior.superseded_by_id) {
    throw new ApiError(409, "ALREADY_REGENERATED", "This report has already been regenerated; regenerate its latest version instead.");
  }

  const { start, end } = resolvePeriod(prior.period_preset as PeriodPreset);
  const newId_ = newId();
  const now = nowIso();

  try {
    const content = await buildReportContent(
      prior.report_type as ReportType,
      { scopeType: prior.scope_type as ScopeType, organizationId: prior.organization_id, machineId: prior.machine_id },
      start,
      end
    );
    await db.sql`
      INSERT INTO report_archives (id, report_definition_id, report_type, scope_type, organization_id, machine_id, period_preset, period_start, period_end, content, status, report_version, regenerated_from_id, generated_at, generated_by)
      VALUES (${newId_}, ${prior.report_definition_id}, ${prior.report_type}, ${prior.scope_type}, ${prior.organization_id}, ${prior.machine_id}, ${prior.period_preset}, ${start}, ${end}, ${JSON.stringify(content)}, 'COMPLETED', ${prior.report_version + 1}, ${prior.id}, ${now}, ${actor.id})
    `;
  } catch (e) {
    const message = e instanceof ApiError ? e.message : e instanceof Error ? e.message : "Report generation failed";
    await db.sql`
      INSERT INTO report_archives (id, report_definition_id, report_type, scope_type, organization_id, machine_id, period_preset, period_start, period_end, content, status, error_message, report_version, regenerated_from_id, generated_at, generated_by)
      VALUES (${newId_}, ${prior.report_definition_id}, ${prior.report_type}, ${prior.scope_type}, ${prior.organization_id}, ${prior.machine_id}, ${prior.period_preset}, ${start}, ${end}, '{}', 'FAILED', ${message}, ${prior.report_version + 1}, ${prior.id}, ${now}, ${actor.id})
    `;
  }

  await db.sql`UPDATE report_archives SET superseded_by_id = ${newId_} WHERE id = ${prior.id}`;
  const rows = await db.sql<ReportArchiveRow>`SELECT * FROM report_archives WHERE id = ${newId_}`;
  return NextResponse.json(reportArchiveOut(rows[0]), { status: 201 });
});
