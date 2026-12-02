import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { dataQualityScoreOut, type DataQualityScoreRow } from "@/lib/server/serializers";
import { getMachineOr404, assertMachineInScope } from "@/lib/server/diagnostics-helpers";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "historian.view");
  const orgId = scopeOrgId(user);
  const url = new URL(req.url);
  const machineId = url.searchParams.get("machine_id");
  if (!machineId) return errorResponse(400, "INVALID_QUERY", "machine_id is required");
  const machine = await getMachineOr404(machineId);
  assertMachineInScope(orgId, machine);

  const rows = await db.sql<DataQualityScoreRow>`
    SELECT * FROM data_quality_scores WHERE machine_id = ${machineId} ORDER BY created_at DESC LIMIT 50
  `;
  return NextResponse.json(rows.map(dataQualityScoreOut));
});
