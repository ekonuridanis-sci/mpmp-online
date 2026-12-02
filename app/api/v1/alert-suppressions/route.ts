import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { alertSuppressionOut, type AlertSuppressionRow } from "@/lib/server/serializers";
import { getMachineOr404, assertMachineInScope, writeMachineEvent } from "@/lib/server/diagnostics-helpers";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "suppression.read");
  const orgId = scopeOrgId(user);
  const url = new URL(req.url);
  const machineId = url.searchParams.get("machine_id");

  let rows: AlertSuppressionRow[];
  if (orgId && machineId) {
    rows = await db.sql<AlertSuppressionRow>`SELECT * FROM alert_suppressions WHERE organization_id = ${orgId} AND machine_id = ${machineId} ORDER BY starts_at DESC`;
  } else if (orgId) {
    rows = await db.sql<AlertSuppressionRow>`SELECT * FROM alert_suppressions WHERE organization_id = ${orgId} ORDER BY starts_at DESC`;
  } else if (machineId) {
    rows = await db.sql<AlertSuppressionRow>`SELECT * FROM alert_suppressions WHERE machine_id = ${machineId} ORDER BY starts_at DESC`;
  } else {
    rows = await db.sql<AlertSuppressionRow>`SELECT * FROM alert_suppressions ORDER BY starts_at DESC`;
  }
  return NextResponse.json(rows.map(alertSuppressionOut));
});

// Starting a MACHINE-scoped suppression with reason=MAINTENANCE sets the
// machine's status to MAINTENANCE (the same mechanism the original's
// machine_status_service reads) -- see the migration's deviation notes for
// why this only happens on explicit start/end, never automatically when
// ends_at is reached (no background worker exists here).
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "suppression.write");
  const body = (await req.json()) as {
    organization_id?: string;
    scope?: string;
    machine_id?: string;
    reason?: string;
    notes?: string;
    starts_at?: string;
    ends_at?: string;
  };
  if (!body.scope || !body.reason || !body.starts_at) {
    return errorResponse(400, "INVALID_BODY", "scope, reason and starts_at are required");
  }
  if (body.scope === "MACHINE" && !body.machine_id) {
    return errorResponse(400, "INVALID_BODY", "machine_id is required when scope is MACHINE");
  }

  const isSuperAdmin = actor.roles.includes("SUPER_ADMIN");
  const orgId = scopeOrgId(actor);
  let organizationId: string;
  let machine = null;
  if (body.machine_id) {
    machine = await getMachineOr404(body.machine_id);
    assertMachineInScope(orgId, machine);
    organizationId = machine.organization_id;
  } else if (isSuperAdmin) {
    if (!body.organization_id) return errorResponse(400, "INVALID_BODY", "organization_id is required");
    organizationId = body.organization_id;
  } else {
    if (body.organization_id && body.organization_id !== orgId) {
      throw new ApiError(403, "FORBIDDEN", "Cannot create a suppression outside your own organization");
    }
    organizationId = orgId as string;
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO alert_suppressions (id, organization_id, scope, machine_id, reason, notes, starts_at, ends_at, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${organizationId}, ${body.scope}, ${body.machine_id ?? null}, ${body.reason}, ${body.notes ?? null}, ${body.starts_at}, ${body.ends_at ?? null}, false, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  if (machine && body.reason === "MAINTENANCE") {
    await db.sql`UPDATE machines SET status = 'MAINTENANCE', updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${machine.id}`;
  }
  // machine_events.machine_id is NOT NULL -- an ORGANIZATION-scoped
  // suppression has no single machine to attach the event to, so only a
  // MACHINE-scoped suppression gets a timeline entry (disclosed limitation).
  if (machine) {
    await writeMachineEvent({
      machineId: machine.id, organizationId, eventType: "SUPPRESSION_STARTED",
      title: `Suppression started (${body.reason})`, data: { scope: body.scope, reason: body.reason },
    });
  }
  const rows = await db.sql<AlertSuppressionRow>`SELECT * FROM alert_suppressions WHERE id = ${id}`;
  return NextResponse.json(alertSuppressionOut(rows[0]), { status: 201 });
});
