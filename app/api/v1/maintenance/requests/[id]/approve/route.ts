import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { reqOut, getMaintenanceRequestOr404, assertMaintenanceRequestInScope, type MaintenanceRequestRow } from "@/lib/server/maintenance-helpers";

// Security fix (batch 17): no org check at all -- see
// maintenance-helpers.ts's comment for the full explanation.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "maintenance.write");
  const r = await getMaintenanceRequestOr404(params.id);
  assertMaintenanceRequestInScope(scopeOrgId(actor), r);
  if (r.status !== "SUBMITTED") {
    throw new ApiError(409, "INVALID_TRANSITION", `Cannot approve from ${r.status}`);
  }
  await db.sql`UPDATE maintenance_requests SET status = 'APPROVED', updated_at = now() WHERE id = ${params.id}`;
  const updated = await db.sql<MaintenanceRequestRow>`SELECT * FROM maintenance_requests WHERE id = ${params.id}`;
  return NextResponse.json(reqOut(updated[0]));
});
