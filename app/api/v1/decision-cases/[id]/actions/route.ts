import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db, newId, nowIso } from "@/lib/server/db";
import { decisionActionOut, type DecisionActionRow } from "@/lib/server/serializers";
import { getCaseOr404, assertCaseInScope, getOptionOr404InCase, writeCaseStatusHistory, ENGINE_BACKED_ACTION_TYPES } from "@/lib/server/decision-helpers";

// Action Integration (migration header #5): dispatches a REAL
// work_orders/maintenance_requests row for the 2 engine-backed action
// types, through the exact same insert shape those modules' own POST
// routes use (batch 6/9) -- never a parallel/duplicate engine. The other
// 6 action types get an honestly status-only decision_actions row with no
// backing engine, per the original's own disclosed limitation.
//
// This is the one and only place a real-world side effect is created from
// a Decision Case, and it only runs after an explicit human APPROVE via
// /decide -- never automatically. Creating the action moves the case from
// APPROVED to IMPLEMENTED; nothing here writes to a PLC/DCS/SCADA/
// actuator or executes anything by itself.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "decision_case.manage");
  const orgId = scopeOrgId(actor);
  const decisionCase = await getCaseOr404(params.id);
  assertCaseInScope(orgId, decisionCase);

  if (decisionCase.status !== "APPROVED" || !decisionCase.selected_option_id) {
    return errorResponse(409, "NOT_APPROVED", "A Decision Action can only be created for a case that is APPROVED and has a selected option.");
  }
  const existing = await db.sql<{ id: string }>`SELECT id FROM decision_actions WHERE case_id = ${decisionCase.id} AND status != 'CANCELLED'`;
  if (existing.length > 0) {
    return errorResponse(409, "ACTION_EXISTS", "This case already has a non-cancelled Decision Action.");
  }

  const option = await getOptionOr404InCase(decisionCase.id, decisionCase.selected_option_id);
  const body = (await req.json().catch(() => ({}))) as { notes?: string };
  const id = newId();
  const now = nowIso();
  let workOrderId: string | null = null;
  let maintenanceRequestId: string | null = null;

  if (option.action_type === "WORK_ORDER") {
    workOrderId = newId();
    await db.sql`
      INSERT INTO work_orders (id, machine_id, title, maintenance_type, priority, status, notes, created_at, updated_at)
      VALUES (${workOrderId}, ${decisionCase.machine_id}, ${option.title}, 'CORRECTIVE', 'MEDIUM', 'DRAFT', ${`From Decision Case: ${decisionCase.title}`}, ${now}, ${now})
    `;
  } else if (option.action_type === "MAINTENANCE_REQUEST") {
    maintenanceRequestId = newId();
    await db.sql`
      INSERT INTO maintenance_requests (id, machine_id, source_type, alert_id, problem_description, severity, status, requested_by, created_at, updated_at)
      VALUES (${maintenanceRequestId}, ${decisionCase.machine_id}, 'MANUAL', NULL, ${option.description ?? option.title}, 'MEDIUM', 'SUBMITTED', ${actor.id}, ${now}, ${now})
    `;
  }

  const status = ENGINE_BACKED_ACTION_TYPES.has(option.action_type) ? "DISPATCHED" : "PENDING";
  await db.sql`
    INSERT INTO decision_actions (id, case_id, option_id, action_type, status, work_order_id, maintenance_request_id, notes, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${decisionCase.id}, ${option.id}, ${option.action_type}, ${status}, ${workOrderId}, ${maintenanceRequestId}, ${body.notes ?? null}, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;

  await db.sql`UPDATE decision_cases SET status = 'IMPLEMENTED', updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${decisionCase.id}`;
  await writeCaseStatusHistory(decisionCase.id, "APPROVED", "IMPLEMENTED", "Decision Action created.", actor.id);

  const rows = await db.sql<DecisionActionRow>`SELECT * FROM decision_actions WHERE id = ${id}`;
  return NextResponse.json(decisionActionOut(rows[0]), { status: 201 });
});
