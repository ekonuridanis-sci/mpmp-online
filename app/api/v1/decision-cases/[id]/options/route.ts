import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db, newId, nowIso } from "@/lib/server/db";
import { decisionOptionOut, type DecisionOptionRow } from "@/lib/server/serializers";
import { getCaseOr404, assertCaseInScope, CASE_EDITABLE_STATUSES, DECISION_ACTION_TYPES } from "@/lib/server/decision-helpers";

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "decision_case.manage");
  const orgId = scopeOrgId(actor);
  const decisionCase = await getCaseOr404(params.id);
  assertCaseInScope(orgId, decisionCase);
  if (!CASE_EDITABLE_STATUSES.has(decisionCase.status)) {
    return errorResponse(409, "NOT_EDITABLE", `Case is ${decisionCase.status}; options can only be added while DRAFT or DATA_REQUESTED.`);
  }

  const body = (await req.json()) as {
    title?: string;
    description?: string;
    action_type?: string;
    estimated_cost?: number;
    estimated_duration_hours?: number;
    pros?: string[];
    cons?: string[];
  };
  if (!body.title || !body.action_type) return errorResponse(400, "INVALID_BODY", "title and action_type are required");
  if (!(DECISION_ACTION_TYPES as readonly string[]).includes(body.action_type)) {
    return errorResponse(400, "INVALID_BODY", `action_type must be one of ${DECISION_ACTION_TYPES.join(", ")}`);
  }
  if (body.pros !== undefined && !Array.isArray(body.pros)) return errorResponse(400, "INVALID_BODY", "pros must be an array of strings");
  if (body.cons !== undefined && !Array.isArray(body.cons)) return errorResponse(400, "INVALID_BODY", "cons must be an array of strings");

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO decision_options (id, case_id, title, description, action_type, estimated_cost, estimated_duration_hours, pros, cons, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (
      ${id}, ${decisionCase.id}, ${body.title}, ${body.description ?? null}, ${body.action_type},
      ${body.estimated_cost ?? null}, ${body.estimated_duration_hours ?? null},
      ${body.pros ? db.sql.json(body.pros) : null}, ${body.cons ? db.sql.json(body.cons) : null},
      ${decisionCase.is_demo}, ${now}, ${now}, ${actor.id}, ${actor.id}
    )
  `;
  const rows = await db.sql<DecisionOptionRow>`SELECT * FROM decision_options WHERE id = ${id}`;
  return NextResponse.json(decisionOptionOut(rows[0]), { status: 201 });
});
