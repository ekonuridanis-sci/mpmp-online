import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { analyticsOpportunityRuleOut, type AnalyticsOpportunityRuleRow } from "@/lib/server/serializers";
import { getOpportunityRuleOr404, assertOpportunityRuleInScope } from "@/lib/server/analytics-helpers";

// A status flip (ACTIVE/DISABLED) on the CURRENT version -- not a content
// edit, so it does NOT create a new version (distinct from PATCH above).
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.manage_rules");
  const orgId = scopeOrgId(actor);
  const row = await getOpportunityRuleOr404(params.id);
  assertOpportunityRuleInScope(orgId, row);
  const body = await req.json();
  if (typeof body?.enabled !== "boolean") throw new ApiError(400, "INVALID_BODY", "enabled (boolean) is required");

  const now = nowIso();
  await db.sql`UPDATE analytics_opportunity_rules SET status = ${body.enabled ? "ACTIVE" : "DISABLED"}, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.id}`;
  const rows = await db.sql<AnalyticsOpportunityRuleRow>`SELECT * FROM analytics_opportunity_rules WHERE id = ${row.id}`;
  return NextResponse.json(analyticsOpportunityRuleOut(rows[0]));
});
