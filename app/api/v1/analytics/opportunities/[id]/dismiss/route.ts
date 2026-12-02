import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { analyticsOpportunityOut, type AnalyticsOpportunityRow } from "@/lib/server/serializers";
import { getOpportunityOr404, assertOrgScope } from "@/lib/server/analytics-helpers";

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.run");
  const orgId = scopeOrgId(actor);
  const row = await getOpportunityOr404(params.id);
  assertOrgScope(orgId, row.organization_id);
  if (row.status !== "OPEN") throw new ApiError(409, "NOT_OPEN", "Only an OPEN opportunity can be dismissed");
  const body = await req.json().catch(() => ({}));

  const now = nowIso();
  await db.sql`UPDATE analytics_opportunities SET status = 'DISMISSED', dismissed_at = ${now}, dismissed_by = ${actor.id}, dismiss_reason = ${body?.reason ?? null} WHERE id = ${row.id}`;
  const rows = await db.sql<AnalyticsOpportunityRow>`SELECT * FROM analytics_opportunities WHERE id = ${row.id}`;
  return NextResponse.json(analyticsOpportunityOut(rows[0]));
});
