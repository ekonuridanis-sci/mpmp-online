import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { reportArchiveOut } from "@/lib/server/serializers";
import { assertReportArchiveInScope, getReportArchiveOr404 } from "@/lib/server/reporting-helpers";

// No PATCH/DELETE here -- a report_archives row is immutable once written,
// exactly like the original's own "a COMPLETED report_archive row is never
// edited in place" rule. Regenerating creates a NEW row (see .../regenerate).
export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "report.read");
  const row = await getReportArchiveOr404(params.id);
  assertReportArchiveInScope(scopeOrgId(user), row);
  return NextResponse.json(reportArchiveOut(row, true));
});
