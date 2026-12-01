import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { validateBatchById } from "@/lib/server/batch-operations";

export const POST = withErrorHandling(async (req, { params }) => {
  await requirePermission(req, "measurement.write");
  const result = await validateBatchById(params.id);
  return NextResponse.json(result);
});
