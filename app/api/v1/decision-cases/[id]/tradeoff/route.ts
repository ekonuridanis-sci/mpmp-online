import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { getCaseOr404, assertCaseInScope, computeTradeoff } from "@/lib/server/decision-helpers";

// Computed-on-read only (migration header #3) -- a side-by-side
// comparison, never a best-option/ranking field.
export const GET = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "command_center.view");
  const orgId = scopeOrgId(actor);
  const decisionCase = await getCaseOr404(params.id);
  assertCaseInScope(orgId, decisionCase);
  const rows = await computeTradeoff(decisionCase.id);
  return NextResponse.json(rows);
});
