import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db, nowIso } from "@/lib/server/db";
import { decisionActionOut, type DecisionActionRow } from "@/lib/server/serializers";
import { getCaseOr404, assertCaseInScope, ENGINE_BACKED_ACTION_TYPES } from "@/lib/server/decision-helpers";

const ACTION_STATUSES = ["PENDING", "DISPATCHED", "COMPLETED", "CANCELLED"];

// Manual status tracking ONLY for the 6 action types with no backing
// engine (migration header #5). For WORK_ORDER/MAINTENANCE_REQUEST, this
// route refuses -- their status is the linked work_orders/
// maintenance_requests row's own status, tracked through those modules'
// existing transition endpoints, never duplicated here.
export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "decision_case.manage");
  const orgId = scopeOrgId(actor);
  const decisionCase = await getCaseOr404(params.id);
  assertCaseInScope(orgId, decisionCase);

  const rows = await db.sql<DecisionActionRow>`SELECT * FROM decision_actions WHERE id = ${params.actionId} AND case_id = ${decisionCase.id}`;
  const action = rows[0];
  if (!action) return errorResponse(404, "NOT_FOUND", "Decision action not found on this case");

  if (ENGINE_BACKED_ACTION_TYPES.has(action.action_type)) {
    return errorResponse(409, "DERIVED_STATUS", `This action's status is derived from its linked ${action.action_type === "WORK_ORDER" ? "work order" : "maintenance request"} -- update that record's own status instead.`);
  }

  const body = (await req.json()) as { status?: string };
  if (!body.status || !ACTION_STATUSES.includes(body.status)) {
    return errorResponse(400, "INVALID_BODY", `status must be one of ${ACTION_STATUSES.join(", ")}`);
  }

  const now = nowIso();
  await db.sql`UPDATE decision_actions SET status = ${body.status}, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${action.id}`;
  const updated = await db.sql<DecisionActionRow>`SELECT * FROM decision_actions WHERE id = ${action.id}`;
  return NextResponse.json(decisionActionOut(updated[0]));
});
