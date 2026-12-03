import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { db } from "@/lib/server/db";
import { operationalInsightOut, type OperationalInsightRow } from "@/lib/server/serializers";

export const GET = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "command_center.view");
  const orgId = scopeOrgId(actor);
  const rows = orgId
    ? await db.sql<OperationalInsightRow>`SELECT * FROM operational_insights WHERE organization_id = ${orgId} AND is_latest = true ORDER BY created_at DESC`
    : await db.sql<OperationalInsightRow>`SELECT * FROM operational_insights WHERE is_latest = true ORDER BY created_at DESC`;
  return NextResponse.json(rows.map(operationalInsightOut));
});
