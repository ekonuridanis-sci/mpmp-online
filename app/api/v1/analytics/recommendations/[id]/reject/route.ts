import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { analyticsOptimizationRecommendationOut, type AnalyticsOptimizationRecommendationRow } from "@/lib/server/serializers";
import { getRecommendationOr404, assertOrgScope } from "@/lib/server/analytics-helpers";

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.approve_recommendation");
  const orgId = scopeOrgId(actor);
  const row = await getRecommendationOr404(params.id);
  assertOrgScope(orgId, row.organization_id);
  if (row.status !== "PROPOSED") throw new ApiError(409, "NOT_PROPOSED", "Only a PROPOSED recommendation can be rejected");
  const body = await req.json();
  if (!body?.reason || typeof body.reason !== "string" || body.reason.trim() === "") {
    throw new ApiError(400, "INVALID_BODY", "reason (non-empty) is required to reject a recommendation");
  }

  const now = nowIso();
  await db.sql`UPDATE analytics_optimization_recommendations SET status = 'REJECTED', review_reason = ${body.reason}, reviewed_at = ${now}, reviewed_by = ${actor.id} WHERE id = ${row.id}`;
  const rows = await db.sql<AnalyticsOptimizationRecommendationRow>`SELECT * FROM analytics_optimization_recommendations WHERE id = ${row.id}`;
  return NextResponse.json(analyticsOptimizationRecommendationOut(rows[0]));
});
