import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { reqOut, type MaintenanceRequestRow } from "@/lib/server/maintenance-helpers";

export const GET = withErrorHandling(async (req) => {
  await requirePermission(req, "maintenance.read");
  const url = new URL(req.url);
  const machineId = url.searchParams.get("machine_id");
  const rows = machineId
    ? await db.sql<MaintenanceRequestRow>`SELECT * FROM maintenance_requests WHERE machine_id = ${machineId} ORDER BY created_at DESC`
    : await db.sql<MaintenanceRequestRow>`SELECT * FROM maintenance_requests ORDER BY created_at DESC`;
  return NextResponse.json(rows.map(reqOut));
});

export const POST = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "maintenance.write");
  const body = (await req.json()) as {
    machine_id?: string;
    source_type?: string;
    alert_id?: string;
    problem_description?: string;
    severity?: string;
  };
  if (!body.machine_id || !body.problem_description) {
    return errorResponse(400, "INVALID_BODY", "machine_id and problem_description are required");
  }
  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO maintenance_requests (id, machine_id, source_type, alert_id, problem_description, severity, status, requested_by, created_at, updated_at)
    VALUES (${id}, ${body.machine_id}, ${body.source_type ?? "MANUAL"}, ${body.alert_id ?? null}, ${body.problem_description}, ${body.severity ?? "MEDIUM"}, 'SUBMITTED', ${user.id}, ${now}, ${now})
  `;
  const rows = await db.sql<MaintenanceRequestRow>`SELECT * FROM maintenance_requests WHERE id = ${id}`;
  return NextResponse.json(reqOut(rows[0]), { status: 201 });
});
