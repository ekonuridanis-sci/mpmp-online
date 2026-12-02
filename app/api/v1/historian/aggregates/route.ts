import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { historianAggregateOut, type HistorianAggregateRow } from "@/lib/server/serializers";
import { getMachineOr404, assertMachineInScope } from "@/lib/server/diagnostics-helpers";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "historian.view");
  const orgId = scopeOrgId(user);
  const url = new URL(req.url);
  const machineId = url.searchParams.get("machine_id");
  if (!machineId) return errorResponse(400, "INVALID_QUERY", "machine_id is required");
  const machine = await getMachineOr404(machineId);
  assertMachineInScope(orgId, machine);

  const parameterDefinitionId = url.searchParams.get("parameter_definition_id");
  const bucketSize = url.searchParams.get("bucket_size");
  const method = url.searchParams.get("method");

  const conditions = ["machine_id = $1"];
  const params: string[] = [machineId];
  if (parameterDefinitionId) { params.push(parameterDefinitionId); conditions.push(`parameter_definition_id = $${params.length}`); }
  if (bucketSize) { params.push(bucketSize); conditions.push(`bucket_size = $${params.length}`); }
  if (method) { params.push(method); conditions.push(`method = $${params.length}`); }

  const rows = (await db.sql.unsafe(`
    SELECT * FROM historian_aggregates WHERE ${conditions.join(" AND ")} ORDER BY bucket_start DESC LIMIT 500
  `, params)) as unknown as HistorianAggregateRow[];
  return NextResponse.json(rows.map(historianAggregateOut));
});
