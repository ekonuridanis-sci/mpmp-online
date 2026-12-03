import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db, nowIso } from "@/lib/server/db";
import {
  decisionCaseOut,
  decisionEvidenceOut,
  decisionOptionOut,
  decisionSimulationOut,
  decisionActionOut,
  type DecisionCaseRow,
  type DecisionEvidenceRow,
  type DecisionOptionRow,
  type DecisionSimulationRow,
  type DecisionActionRow,
} from "@/lib/server/serializers";
import { getCaseOr404, assertCaseInScope, CASE_EDITABLE_STATUSES } from "@/lib/server/decision-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "command_center.view");
  const orgId = scopeOrgId(actor);
  const decisionCase = await getCaseOr404(params.id);
  assertCaseInScope(orgId, decisionCase);

  const evidence = await db.sql<DecisionEvidenceRow>`SELECT * FROM decision_evidence WHERE case_id = ${decisionCase.id} ORDER BY added_at ASC`;
  const options = await db.sql<DecisionOptionRow>`SELECT * FROM decision_options WHERE case_id = ${decisionCase.id} ORDER BY created_at ASC`;

  const optionsOut = [];
  for (const o of options) {
    const sims = await db.sql<DecisionSimulationRow>`SELECT * FROM decision_simulations WHERE option_id = ${o.id} ORDER BY created_at DESC`;
    optionsOut.push({ ...decisionOptionOut(o), simulations: sims.map(decisionSimulationOut) });
  }

  const actions = await db.sql<DecisionActionRow>`SELECT * FROM decision_actions WHERE case_id = ${decisionCase.id} ORDER BY created_at ASC`;

  return NextResponse.json({
    ...decisionCaseOut(decisionCase),
    evidence: evidence.map(decisionEvidenceOut),
    options: optionsOut,
    actions: actions.map(decisionActionOut),
  });
});

// Title/description only, and only while the case is still being
// assembled (DRAFT/DATA_REQUESTED) -- once it's under review or decided,
// its own identity shouldn't shift under the reviewer/approver.
export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "decision_case.manage");
  const orgId = scopeOrgId(actor);
  const decisionCase = await getCaseOr404(params.id);
  assertCaseInScope(orgId, decisionCase);
  if (!CASE_EDITABLE_STATUSES.has(decisionCase.status)) {
    return errorResponse(409, "NOT_EDITABLE", `Case is ${decisionCase.status}; title/description can only be edited while DRAFT or DATA_REQUESTED.`);
  }

  const body = (await req.json()) as { title?: string; description?: string | null };
  const now = nowIso();
  await db.sql`
    UPDATE decision_cases
    SET title = ${body.title ?? decisionCase.title}, description = ${body.description !== undefined ? body.description : decisionCase.description},
        updated_at = ${now}, updated_by = ${actor.id}
    WHERE id = ${decisionCase.id}
  `;
  const rows = await db.sql<DecisionCaseRow>`SELECT * FROM decision_cases WHERE id = ${decisionCase.id}`;
  return NextResponse.json(decisionCaseOut(rows[0]));
});
