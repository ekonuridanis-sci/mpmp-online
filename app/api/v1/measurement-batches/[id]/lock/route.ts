import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { batchOut, type BatchRow } from "@/lib/server/serializers";
import { getBatchOr404, assertBatchInScope } from "@/lib/server/measurement-helpers";

// Security fix (batch 17): no org check at all -- see
// measurement-helpers.ts's comment for the full explanation.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "measurement.write");
  const batchId = params.id;
  const scoped = await getBatchOr404(batchId);
  assertBatchInScope(scopeOrgId(actor), scoped);
  const rows = await db.sql<BatchRow>`SELECT * FROM measurement_batches WHERE id = ${batchId}`;
  const batch = rows[0];
  if (!batch) throw new ApiError(404, "NOT_FOUND", "Batch not found");
  if (batch.status !== "CALCULATED") {
    throw new ApiError(409, "NOT_CALCULATED", "Batch must be calculated before it can be locked");
  }
  await db.sql`UPDATE measurement_batches SET status = 'LOCKED', updated_at = now() WHERE id = ${batchId}`;
  const updated = await db.sql<BatchRow>`SELECT * FROM measurement_batches WHERE id = ${batchId}`;
  return NextResponse.json(batchOut(updated[0]));
});
