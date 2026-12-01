import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { checkTransition, getWorkOrderOr404, woOut, type WorkOrderRow } from "@/lib/server/maintenance-helpers";

export const POST = withErrorHandling(async (req, { params }) => {
  await requirePermission(req, "maintenance.write");
  const w = await getWorkOrderOr404(params.id);
  checkTransition(w.status, "SCHEDULED");

  let body: { scheduled_date?: string } = {};
  try {
    body = await req.json();
  } catch {
    // no body is fine; defaults to today
  }
  const scheduledDate = body.scheduled_date || new Date().toISOString().slice(0, 10);

  await db.sql`UPDATE work_orders SET status = 'SCHEDULED', scheduled_date = ${scheduledDate}, updated_at = now() WHERE id = ${params.id}`;
  const updated = await db.sql<WorkOrderRow>`SELECT * FROM work_orders WHERE id = ${params.id}`;
  return NextResponse.json(woOut(updated[0]));
});
