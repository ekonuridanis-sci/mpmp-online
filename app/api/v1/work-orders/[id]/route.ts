import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { getWorkOrderOr404, assertWorkOrderInScope, woOut } from "@/lib/server/maintenance-helpers";

// Security fix (batch 17): no org check at all -- see
// maintenance-helpers.ts's comment for the full explanation.
export const GET = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "maintenance.read");
  const w = await getWorkOrderOr404(params.id);
  assertWorkOrderInScope(scopeOrgId(actor), w);
  return NextResponse.json(woOut(w));
});
