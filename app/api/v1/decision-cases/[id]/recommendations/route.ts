import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { getCaseOr404, assertCaseInScope, computeRecommendations } from "@/lib/server/decision-helpers";

// Computed-on-read only (migration header #3) -- confidence is evidence
// quality only, never an outcome success probability, and no field here
// ever names a "best" or "recommended" option; the human reviewer decides.
export const GET = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "command_center.view");
  const orgId = scopeOrgId(actor);
  const decisionCase = await getCaseOr404(params.id);
  assertCaseInScope(orgId, decisionCase);
  const rows = await computeRecommendations(decisionCase.id);
  return NextResponse.json(rows);
});
