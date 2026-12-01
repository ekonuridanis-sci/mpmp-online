import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { manualOverrideOut, type ManualOverrideRow } from "@/lib/server/serializers";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "condition.view");
  const orgId = scopeOrgId(user);
  const url = new URL(req.url);
  const machineId = url.searchParams.get("machine_id");

  let rows: ManualOverrideRow[];
  if (orgId && machineId) {
    rows = await db.sql<ManualOverrideRow>`
      SELECT mo.* FROM manual_overrides mo JOIN machines m ON m.id = mo.machine_id
      WHERE m.organization_id = ${orgId} AND mo.machine_id = ${machineId}
      ORDER BY mo.created_at DESC
    `;
  } else if (orgId) {
    rows = await db.sql<ManualOverrideRow>`
      SELECT mo.* FROM manual_overrides mo JOIN machines m ON m.id = mo.machine_id
      WHERE m.organization_id = ${orgId}
      ORDER BY mo.created_at DESC
    `;
  } else if (machineId) {
    rows = await db.sql<ManualOverrideRow>`SELECT * FROM manual_overrides WHERE machine_id = ${machineId} ORDER BY created_at DESC`;
  } else {
    rows = await db.sql<ManualOverrideRow>`SELECT * FROM manual_overrides ORDER BY created_at DESC`;
  }
  return NextResponse.json(rows.map(manualOverrideOut));
});

// Deliberate deviation from the original: the original models a separate
// request (manual_override.create) vs. approve (manual_override.approve)
// step. This ported platform has no pending-approval queue UI, so
// creating an override here requires the higher condition.approve
// permission and takes effect immediately (status ACTIVE on insert) --
// it is a logged, immediate decision rather than a request awaiting a
// second approver. It is also a standalone decision record: it does NOT
// back-write any flag onto a real Measurement row (no such column exists
// in this ported measurements table).
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "condition.approve");
  const body = (await req.json()) as {
    machine_id?: string;
    parameter_id?: string;
    original_value?: number;
    override_value?: number;
    reason?: string;
    expires_at?: string;
  };
  if (!body.machine_id || !body.parameter_id || body.override_value === undefined || !body.reason) {
    return errorResponse(400, "INVALID_BODY", "machine_id, parameter_id, override_value and reason are required");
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
    INSERT INTO manual_overrides (id, machine_id, parameter_id, original_value, override_value, reason, requested_by, approved_by, status, expires_at, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${body.machine_id}, ${body.parameter_id}, ${body.original_value ?? null}, ${body.override_value}, ${body.reason}, ${actor.id}, ${actor.id}, 'ACTIVE', ${body.expires_at ?? null}, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<ManualOverrideRow>`SELECT * FROM manual_overrides WHERE id = ${id}`;
  return NextResponse.json(manualOverrideOut(rows[0]), { status: 201 });
});
