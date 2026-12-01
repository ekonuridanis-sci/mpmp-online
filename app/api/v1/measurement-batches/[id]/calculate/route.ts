import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { calculateBatchById } from "@/lib/server/batch-operations";

export const POST = withErrorHandling(async (req, { params }) => {
  await requirePermission(req, "calculation.write");
  const result = await calculateBatchById(params.id);
  return NextResponse.json(result);
});
