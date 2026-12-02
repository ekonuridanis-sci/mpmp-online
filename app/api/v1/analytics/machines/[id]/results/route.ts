import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { analyticsResultOut, type AnalyticsResultRow } from "@/lib/server/serializers";
import { scopedMachineOr404 } from "@/lib/server/analytics-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.view");
  const orgId = scopeOrgId(actor);
  const machine = await scopedMachineOr404(params.id, orgId);
  const url = new URL(req.url);
  const resultType = url.searchParams.get("result_type");
  const rows = resultType
    ? await db.sql<AnalyticsResultRow>`SELECT * FROM analytics_results WHERE machine_id = ${machine.id} AND result_type = ${resultType} ORDER BY computed_at DESC LIMIT 100`
    : await db.sql<AnalyticsResultRow>`SELECT * FROM analytics_results WHERE machine_id = ${machine.id} ORDER BY computed_at DESC LIMIT 100`;
  return NextResponse.json(rows.map(analyticsResultOut));
});
