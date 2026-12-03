import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { checkTransition, getWorkOrderOr404, assertWorkOrderInScope, woOut, type WorkOrderRow } from "@/lib/server/maintenance-helpers";

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "maintenance.write");
  const w = await getWorkOrderOr404(params.id);
  assertWorkOrderInScope(scopeOrgId(actor), w);
  checkTransition(w.status, "IN_PROGRESS");
  await db.sql`UPDATE work_orders SET status = 'IN_PROGRESS', updated_at = now() WHERE id = ${params.id}`;
  const updated = await db.sql<WorkOrderRow>`SELECT * FROM work_orders WHERE id = ${params.id}`;
  return NextResponse.json(woOut(updated[0]));
});
