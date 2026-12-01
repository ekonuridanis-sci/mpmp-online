import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { failureEventOut, type FailureEventRow } from "@/lib/server/serializers";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "condition.view");
  const orgId = scopeOrgId(user);
  const url = new URL(req.url);
  const machineId = url.searchParams.get("machine_id");

  let rows: FailureEventRow[];
  if (orgId && machineId) {
    rows = await db.sql<FailureEventRow>`
      SELECT fe.* FROM failure_events fe JOIN machines m ON m.id = fe.machine_id
      WHERE m.organization_id = ${orgId} AND fe.machine_id = ${machineId}
      ORDER BY fe.detected_at DESC
    `;
  } else if (orgId) {
    rows = await db.sql<FailureEventRow>`
      SELECT fe.* FROM failure_events fe JOIN machines m ON m.id = fe.machine_id
      WHERE m.organization_id = ${orgId}
      ORDER BY fe.detected_at DESC
    `;
  } else if (machineId) {
    rows = await db.sql<FailureEventRow>`SELECT * FROM failure_events WHERE machine_id = ${machineId} ORDER BY detected_at DESC`;
  } else {
    rows = await db.sql<FailureEventRow>`SELECT * FROM failure_events ORDER BY detected_at DESC`;
  }
  return NextResponse.json(rows.map(failureEventOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "condition.write");
  const body = (await req.json()) as {
    machine_id?: string;
    failure_code_id?: string;
    detected_at?: string;
    severity?: string;
    description?: string;
  };
  if (!body.machine_id || !body.failure_code_id || !body.detected_at || !body.severity) {
    return errorResponse(400, "INVALID_BODY", "machine_id, failure_code_id, detected_at and severity are required");
  }

  const orgId = scopeOrgId(actor);
  if (orgId) {
    const machines = await db.sql<{ organization_id: string }>`SELECT organization_id FROM machines WHERE id = ${body.machine_id}`;
    if (!machines[0] || machines[0].organization_id !== orgId) {
      throw new ApiError(404, "NOT_FOUND", "Machine not found");
    }
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO failure_events (id, machine_id, failure_code_id, detected_at, classified_by, classified_at, severity, description, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${body.machine_id}, ${body.failure_code_id}, ${body.detected_at}, ${actor.id}, ${now}, ${body.severity}, ${body.description ?? null}, false, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<FailureEventRow>`SELECT * FROM failure_events WHERE id = ${id}`;
  return NextResponse.json(failureEventOut(rows[0]), { status: 201 });
});
