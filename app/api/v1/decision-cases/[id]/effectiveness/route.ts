import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db } from "@/lib/server/db";
import { decisionEffectivenessOut, type DecisionEffectivenessRow } from "@/lib/server/serializers";
import { getCaseOr404, assertCaseInScope } from "@/lib/server/decision-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "command_center.view");
  const orgId = scopeOrgId(actor);
  const decisionCase = await getCaseOr404(params.id);
  assertCaseInScope(orgId, decisionCase);

  const rows = await db.sql<DecisionEffectivenessRow>`SELECT * FROM decision_effectiveness WHERE case_id = ${decisionCase.id} AND is_latest = true`;
  if (!rows[0]) return errorResponse(404, "NOT_VERIFIED", "This case has not been verified yet, so no effectiveness data exists.");
  return NextResponse.json(decisionEffectivenessOut(rows[0]));
});
