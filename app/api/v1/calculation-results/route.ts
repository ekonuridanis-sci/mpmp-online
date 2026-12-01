import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { calcResultOut, type CalcResultRow } from "@/lib/server/serializers";

export const GET = withErrorHandling(async (req) => {
  await requirePermission(req, "calculation.read");
  const url = new URL(req.url);
  const batchId = url.searchParams.get("batch_id");
  const machineId = url.searchParams.get("machine_id");

  let rows: CalcResultRow[];
  if (batchId && machineId) {
    rows = await db.sql<CalcResultRow>`
      SELECT * FROM calculation_results WHERE is_latest = true AND batch_id = ${batchId} AND machine_id = ${machineId}
    `;
  } else if (batchId) {
    rows = await db.sql<CalcResultRow>`SELECT * FROM calculation_results WHERE is_latest = true AND batch_id = ${batchId}`;
  } else if (machineId) {
    rows = await db.sql<CalcResultRow>`SELECT * FROM calculation_results WHERE is_latest = true AND machine_id = ${machineId}`;
  } else {
    rows = await db.sql<CalcResultRow>`SELECT * FROM calculation_results WHERE is_latest = true`;
  }
  return NextResponse.json(rows.map(calcResultOut));
});
