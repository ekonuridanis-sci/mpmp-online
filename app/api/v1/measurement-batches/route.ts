import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { batchOut, type BatchRow } from "@/lib/server/serializers";
import { getMachineOr404, assertMachineInScope } from "@/lib/server/diagnostics-helpers";

// Security fix (batch 17): this list previously returned every
// organization's measurement batches to anyone with measurement.read --
// see measurement-helpers.ts's comment for the full explanation.
// measurement_batches has no organization_id of its own, so scoping
// requires a join through its machine.
export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "measurement.read");
  const orgId = scopeOrgId(user);
  const url = new URL(req.url);
  const machineId = url.searchParams.get("machine_id");
  const rows = orgId
    ? machineId
      ? await db.sql<BatchRow>`
          SELECT b.* FROM measurement_batches b JOIN machines m ON m.id = b.machine_id
          WHERE b.machine_id = ${machineId} AND m.organization_id = ${orgId} ORDER BY b.period_date DESC
        `
      : await db.sql<BatchRow>`
          SELECT b.* FROM measurement_batches b JOIN machines m ON m.id = b.machine_id
          WHERE m.organization_id = ${orgId} ORDER BY b.period_date DESC
        `
    : machineId
      ? await db.sql<BatchRow>`SELECT * FROM measurement_batches WHERE machine_id = ${machineId} ORDER BY period_date DESC`
      : await db.sql<BatchRow>`SELECT * FROM measurement_batches ORDER BY period_date DESC`;
  return NextResponse.json(rows.map(batchOut));
});

// Security fix (batch 17): previously accepted ANY machine_id with no
// check that it belongs to the caller's own organization -- a user could
// create (and, via the sibling routes, calculate/lock/submit
// measurements into) a batch against another organization's machine.
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "measurement.write");
  const body = (await req.json()) as { machine_id?: string; code?: string; period_date?: string; is_demo?: boolean };
  if (!body.machine_id || !body.code || !body.period_date) {
    return errorResponse(400, "INVALID_BODY", "machine_id, code and period_date are required");
  }
  const machine = await getMachineOr404(body.machine_id);
  assertMachineInScope(scopeOrgId(actor), machine);
  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO measurement_batches (id, machine_id, code, period_date, status, is_demo, created_at, updated_at)
    VALUES (${id}, ${body.machine_id}, ${body.code}, ${body.period_date}, 'DRAFT', ${body.is_demo ?? false}, ${now}, ${now})
  `;
  const rows = await db.sql<BatchRow>`SELECT * FROM measurement_batches WHERE id = ${id}`;
  return NextResponse.json(batchOut(rows[0]), { status: 201 });
});
