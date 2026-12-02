import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { analyticsOpportunityOut, type AnalyticsOpportunityRow } from "@/lib/server/serializers";
import { scopedMachineOr404 } from "@/lib/server/analytics-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.view");
  const orgId = scopeOrgId(actor);
  const machine = await scopedMachineOr404(params.id, orgId);
  const rows = await db.sql<AnalyticsOpportunityRow>`SELECT * FROM analytics_opportunities WHERE machine_id = ${machine.id} ORDER BY detected_at DESC`;
  return NextResponse.json(rows.map(analyticsOpportunityOut));
});
