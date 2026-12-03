import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { getBatchDetail, getBatchOr404, assertBatchInScope } from "@/lib/server/measurement-helpers";

// Security fix (batch 17): no org check at all -- see
// measurement-helpers.ts's comment for the full explanation.
export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "measurement.read");
  const scoped = await getBatchOr404(params.id);
  assertBatchInScope(scopeOrgId(user), scoped);
  const detail = await getBatchDetail(params.id);
  return NextResponse.json(detail);
});
