import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { getWorkOrderOr404, woOut } from "@/lib/server/maintenance-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  await requirePermission(req, "maintenance.read");
  const w = await getWorkOrderOr404(params.id);
  return NextResponse.json(woOut(w));
});
