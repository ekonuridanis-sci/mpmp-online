import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { getBatchDetail } from "@/lib/server/measurement-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  await requirePermission(req, "measurement.read");
  const detail = await getBatchDetail(params.id);
  if (!detail) throw new ApiError(404, "NOT_FOUND", "Batch not found");
  return NextResponse.json(detail);
});
