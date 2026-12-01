import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { woOut, type WorkOrderRow } from "@/lib/server/maintenance-helpers";

export const GET = withErrorHandling(async (req) => {
  await requirePermission(req, "maintenance.read");
  const url = new URL(req.url);
  const machineId = url.searchParams.get("machine_id");
  const rows = machineId
    ? await db.sql<WorkOrderRow>`SELECT * FROM work_orders WHERE machine_id = ${machineId} ORDER BY created_at DESC`
    : await db.sql<WorkOrderRow>`SELECT * FROM work_orders ORDER BY created_at DESC`;
  return NextResponse.json(rows.map(woOut));
});

export const POST = withErrorHandling(async (req) => {
  await requirePermission(req, "maintenance.write");
  const body = (await req.json()) as {
    machine_id?: string;
    title?: string;
    maintenance_type?: string;
    priority?: string;
    notes?: string;
  };
  if (!body.machine_id || !body.title) {
    return errorResponse(400, "INVALID_BODY", "machine_id and title are required");
  }
  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO work_orders (id, machine_id, title, maintenance_type, priority, status, notes, created_at, updated_at)
    VALUES (${id}, ${body.machine_id}, ${body.title}, ${body.maintenance_type ?? "CORRECTIVE"}, ${body.priority ?? "MEDIUM"}, 'DRAFT', ${body.notes ?? null}, ${now}, ${now})
  `;
  const rows = await db.sql<WorkOrderRow>`SELECT * FROM work_orders WHERE id = ${id}`;
  return NextResponse.json(woOut(rows[0]), { status: 201 });
});
