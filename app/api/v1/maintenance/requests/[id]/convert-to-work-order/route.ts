import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { woOut, type MaintenanceRequestRow, type WorkOrderRow } from "@/lib/server/maintenance-helpers";

export const POST = withErrorHandling(async (req, { params }) => {
  await requirePermission(req, "maintenance.write");
  const rows = await db.sql<MaintenanceRequestRow>`SELECT * FROM maintenance_requests WHERE id = ${params.id}`;
  const r = rows[0];
  if (!r) throw new ApiError(404, "NOT_FOUND", "Request not found");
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
