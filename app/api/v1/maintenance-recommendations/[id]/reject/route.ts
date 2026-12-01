import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { maintenanceRecommendationOut } from "@/lib/server/serializers";
import { getRecommendationOr404, assertRecommendationInScope, checkRecommendationTransition } from "@/lib/server/condition-helpers";

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "condition.approve");
  const row = await getRecommendationOr404(params.id);
  assertRecommendationInScope(scopeOrgId(actor), row);
  checkRecommendationTransition(row.status, "REJECTED");

  const body = (await req.json().catch(() => ({}))) as { rejection_reason?: string };
  if (!body.rejection_reason) {
    return errorResponse(400, "INVALID_BODY", "rejection_reason is required");
  }

  const now = nowIso();
  await db.sql`
    UPDATE maintenance_recommendations SET
      status = 'REJECTED',
      rejection_reason = ${body.rejection_reason},
      reviewed_by = COALESCE(reviewed_by, ${actor.id}),
      reviewed_at = COALESCE(reviewed_at, ${now}),
      updated_at = ${now},
      updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  const updated = await getRecommendationOr404(row.id);
  return NextResponse.json(maintenanceRecommendationOut(updated));
});
