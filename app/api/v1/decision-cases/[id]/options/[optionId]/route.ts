import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db, nowIso } from "@/lib/server/db";
import { decisionOptionOut, type DecisionOptionRow } from "@/lib/server/serializers";
import { getCaseOr404, assertCaseInScope, getOptionOr404InCase, CASE_EDITABLE_STATUSES } from "@/lib/server/decision-helpers";

export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "decision_case.manage");
  const orgId = scopeOrgId(actor);
  const decisionCase = await getCaseOr404(params.id);
  assertCaseInScope(orgId, decisionCase);
  const option = await getOptionOr404InCase(decisionCase.id, params.optionId);
  if (!CASE_EDITABLE_STATUSES.has(decisionCase.status)) {
    return errorResponse(409, "NOT_EDITABLE", `Case is ${decisionCase.status}; options can only be edited while DRAFT or DATA_REQUESTED.`);
  }

  const body = (await req.json()) as {
    title?: string;
    description?: string | null;
    estimated_cost?: number | null;
    estimated_duration_hours?: number | null;
    pros?: string[];
    cons?: string[];
  };
  if (body.pros !== undefined && !Array.isArray(body.pros)) return errorResponse(400, "INVALID_BODY", "pros must be an array of strings");
  if (body.cons !== undefined && !Array.isArray(body.cons)) return errorResponse(400, "INVALID_BODY", "cons must be an array of strings");

  const now = nowIso();
  await db.sql`
    UPDATE decision_options SET
      title = ${body.title ?? option.title},
      description = ${body.description !== undefined ? body.description : option.description},
      estimated_cost = ${body.estimated_cost !== undefined ? body.estimated_cost : option.estimated_cost},
      estimated_duration_hours = ${body.estimated_duration_hours !== undefined ? body.estimated_duration_hours : option.estimated_duration_hours},
      pros = ${body.pros !== undefined ? db.sql.json(body.pros) : option.pros ? db.sql.json(option.pros) : null},
      cons = ${body.cons !== undefined ? db.sql.json(body.cons) : option.cons ? db.sql.json(option.cons) : null},
      updated_at = ${now}, updated_by = ${actor.id}
    WHERE id = ${option.id}
  `;
  const rows = await db.sql<DecisionOptionRow>`SELECT * FROM decision_options WHERE id = ${option.id}`;
  return NextResponse.json(decisionOptionOut(rows[0]));
});
