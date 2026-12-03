import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { woOut, getMaintenanceRequestOr404, assertMaintenanceRequestInScope, type WorkOrderRow } from "@/lib/server/maintenance-helpers";

// Security fix (batch 17): no org check at all -- see
// maintenance-helpers.ts's comment for the full explanation.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "maintenance.write");
  const r = await getMaintenanceRequestOr404(params.id);
  assertMaintenanceRequestInScope(scopeOrgId(actor), r);
  if (r.status !== "APPROVED") {
    throw new ApiError(409, "INVALID_TRANSITION", "Request must be approved first");
  }

  let body: { title?: string; maintenance_type?: string } = {};
  try {
    body = await req.json();
  } catch {
    // no body supplied is fine; defaults apply
  }

  const id = newId();
  const now = nowIso();
  const title = body.title || r.problem_description.slice(0, 200);
  await db.sql`
    INSERT INTO work_orders (id, request_id, machine_id, title, maintenance_type, priority, status, created_at, updated_at)
    VALUES (${id}, ${r.id}, ${r.machine_id}, ${title}, ${body.maintenance_type ?? "CORRECTIVE"}, ${r.severity}, 'DRAFT', ${now}, ${now})
  `;
  await db.sql`UPDATE maintenance_requests SET status = 'CONVERTED', updated_at = now() WHERE id = ${r.id}`;

  const woRows = await db.sql<WorkOrderRow>`SELECT * FROM work_orders WHERE id = ${id}`;
  return NextResponse.json(woOut(woRows[0]), { status: 201 });
});
