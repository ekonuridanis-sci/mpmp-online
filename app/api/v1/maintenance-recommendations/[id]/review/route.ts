import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { maintenanceRecommendationOut } from "@/lib/server/serializers";
import { getRecommendationOr404, assertRecommendationInScope, checkRecommendationTransition } from "@/lib/server/condition-helpers";

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "condition.write");
  const row = await getRecommendationOr404(params.id);
  assertRecommendationInScope(scopeOrgId(actor), row);
  checkRecommendationTransition(row.status, "REVIEWED");

  const now = nowIso();
  await db.sql`
    UPDATE maintenance_recommendations SET status = 'REVIEWED', reviewed_by = ${actor.id}, reviewed_at = ${now}, updated_at = ${now}, updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  const updated = await getRecommendationOr404(row.id);
  return NextResponse.json(maintenanceRecommendationOut(updated));
});
