import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { batchOut, type BatchRow } from "@/lib/server/serializers";

export const GET = withErrorHandling(async (req) => {
  await requirePermission(req, "measurement.read");
  const url = new URL(req.url);
  const machineId = url.searchParams.get("machine_id");
  const rows = machineId
    ? await db.sql<BatchRow>`SELECT * FROM measurement_batches WHERE machine_id = ${machineId} ORDER BY period_date DESC`
    : await db.sql<BatchRow>`SELECT * FROM measurement_batches ORDER BY period_date DESC`;
  return NextResponse.json(rows.map(batchOut));
});

export const POST = withErrorHandling(async (req) => {
  await requirePermission(req, "measurement.write");
  const body = (await req.json()) as { machine_id?: string; code?: string; period_date?: string; is_demo?: boolean };
  if (!body.machine_id || !body.code || !body.period_date) {
    return errorResponse(400, "INVALID_BODY", "machine_id, code and period_date are required");
  }
  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO measurement_batches (id, machine_id, code, period_date, status, is_demo, created_at, updated_at)
    VALUES (${id}, ${body.machine_id}, ${body.code}, ${body.period_date}, 'DRAFT', ${body.is_demo ?? false}, ${now}, ${now})
  `;
  const rows = await db.sql<BatchRow>`SELECT * FROM measurement_batches WHERE id = ${id}`;
  return NextResponse.json(batchOut(rows[0]), { status: 201 });
});
