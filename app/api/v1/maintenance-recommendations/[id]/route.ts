import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { maintenanceRecommendationOut } from "@/lib/server/serializers";
import { getRecommendationOr404, assertRecommendationInScope } from "@/lib/server/condition-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "condition.view");
  const row = await getRecommendationOr404(params.id);
  assertRecommendationInScope(scopeOrgId(user), row);
  return NextResponse.json(maintenanceRecommendationOut(row));
});
