import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { woOut, type WorkOrderRow } from "@/lib/server/maintenance-helpers";
import { getMachineOr404, assertMachineInScope } from "@/lib/server/diagnostics-helpers";

// Security fix (batch 17): this list previously returned every
// organization's work orders to anyone with maintenance.read --
// work_orders has no organization_id of its own, so scoping requires a
// join through its machine. See maintenance-helpers.ts's comment for the
// full explanation.
export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "maintenance.read");
  const orgId = scopeOrgId(user);
  const url = new URL(req.url);
  const machineId = url.searchParams.get("machine_id");
  const rows = orgId
    ? machineId
      ? await db.sql<WorkOrderRow>`
          SELECT w.* FROM work_orders w JOIN machines m ON m.id = w.machine_id
          WHERE w.machine_id = ${machineId} AND m.organization_id = ${orgId} ORDER BY w.created_at DESC
        `
      : await db.sql<WorkOrderRow>`
          SELECT w.* FROM work_orders w JOIN machines m ON m.id = w.machine_id
          WHERE m.organization_id = ${orgId} ORDER BY w.created_at DESC
        `
    : machineId
      ? await db.sql<WorkOrderRow>`SELECT * FROM work_orders WHERE machine_id = ${machineId} ORDER BY created_at DESC`
      : await db.sql<WorkOrderRow>`SELECT * FROM work_orders ORDER BY created_at DESC`;
  return NextResponse.json(rows.map(woOut));
});

// Security fix (batch 17): previously accepted ANY machine_id with no
// check that it belongs to the caller's own organization.
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "maintenance.write");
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
  const machine = await getMachineOr404(body.machine_id);
  assertMachineInScope(scopeOrgId(actor), machine);
  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO work_orders (id, machine_id, title, maintenance_type, priority, status, notes, created_at, updated_at)
    VALUES (${id}, ${body.machine_id}, ${body.title}, ${body.maintenance_type ?? "CORRECTIVE"}, ${body.priority ?? "MEDIUM"}, 'DRAFT', ${body.notes ?? null}, ${now}, ${now})
  `;
  const rows = await db.sql<WorkOrderRow>`SELECT * FROM work_orders WHERE id = ${id}`;
  return NextResponse.json(woOut(rows[0]), { status: 201 });
});
