import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { calculateBatchById } from "@/lib/server/batch-operations";
import { getBatchOr404, assertBatchInScope } from "@/lib/server/measurement-helpers";

// Security fix (batch 17): no org check at all -- see
// measurement-helpers.ts's comment for the full explanation.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "calculation.write");
  const scoped = await getBatchOr404(params.id);
  assertBatchInScope(scopeOrgId(actor), scoped);
  const result = await calculateBatchById(params.id);
  return NextResponse.json(result);
});
