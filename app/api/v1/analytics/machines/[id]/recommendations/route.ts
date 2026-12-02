import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { analyticsOptimizationRecommendationOut, type AnalyticsOptimizationRecommendationRow } from "@/lib/server/serializers";
import { scopedMachineOr404 } from "@/lib/server/analytics-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.view");
  const orgId = scopeOrgId(actor);
  const machine = await scopedMachineOr404(params.id, orgId);
  const rows = await db.sql<AnalyticsOptimizationRecommendationRow>`SELECT * FROM analytics_optimization_recommendations WHERE machine_id = ${machine.id} ORDER BY created_at DESC`;
  return NextResponse.json(rows.map(analyticsOptimizationRecommendationOut));
});

// PROPOSED only -- there is no path anywhere in this codebase that applies
// a recommendation to a machine or a connector; the only two things a
// human can do to a PROPOSED row are approve or reject it (see the
// approve/reject routes).
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.run");
  const orgId = scopeOrgId(actor);
  const machine = await scopedMachineOr404(params.id, orgId);
  const body = await req.json();
  const { opportunity_id, title, description, estimated_impact } = body ?? {};
  if (!title || !description) throw new ApiError(400, "INVALID_BODY", "title and description are required");

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO analytics_optimization_recommendations (id, machine_id, organization_id, opportunity_id, title, description, estimated_impact, status, is_demo, created_at, created_by)
    VALUES (${id}, ${machine.id}, ${machine.organization_id}, ${opportunity_id ?? null}, ${title}, ${description}, ${estimated_impact ? JSON.stringify(estimated_impact) : null}, 'PROPOSED', ${machine.is_demo}, ${now}, ${actor.id})
  `;
  const rows = await db.sql<AnalyticsOptimizationRecommendationRow>`SELECT * FROM analytics_optimization_recommendations WHERE id = ${id}`;
  return NextResponse.json(analyticsOptimizationRecommendationOut(rows[0]), { status: 201 });
});
