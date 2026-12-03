import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db, newId, nowIso } from "@/lib/server/db";
import { decisionVerificationOut, decisionEffectivenessOut, type DecisionActionRow, type DecisionVerificationRow, type DecisionEffectivenessRow } from "@/lib/server/serializers";
import { getCaseOr404, assertCaseInScope } from "@/lib/server/decision-helpers";
import { resolveActionCompletion, computeVerification, computeEffectivenessImpacts, insertKnowledgeIfConclusive } from "@/lib/server/decision-verification-helpers";

// Decision Verification (STEP17 Phase C equivalent): a BEFORE/AFTER
// calculated-KPI comparison against the case's own Decision Action's REAL
// completion status -- never against a wish, a plan, or an estimate. Can
// only run once the real downstream record (work_orders/
// maintenance_requests/decision_actions, per which action_type) actually
// reached completion. Writes both a decision_verifications row and a
// decision_effectiveness row together (both append-only/versioned via
// is_latest), and -- only for a conclusive result -- a decision_knowledge
// entry. Gated on decision_case.verify (an engineer-level action,
// migration header deviation #2), distinct from decision_case.manage.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "decision_case.verify");
  const orgId = scopeOrgId(actor);
  const decisionCase = await getCaseOr404(params.id);
  assertCaseInScope(orgId, decisionCase);

  if (decisionCase.status !== "IMPLEMENTED" && decisionCase.status !== "CLOSED") {
    return errorResponse(409, "NOT_IMPLEMENTED", "A case can only be verified once it has reached IMPLEMENTED (or CLOSED).");
  }

  const actionRows = await db.sql<DecisionActionRow>`
    SELECT * FROM decision_actions WHERE case_id = ${decisionCase.id} AND status != 'CANCELLED' ORDER BY created_at DESC LIMIT 1
  `;
  const action = actionRows[0];
  if (!action) {
    return errorResponse(409, "NO_ACTION", "This case has no (non-cancelled) Decision Action to verify yet.");
  }

  const completion = await resolveActionCompletion(action);
  if (!completion.completed || !completion.completedAt) {
    return errorResponse(409, "ACTION_NOT_COMPLETE", "The Decision Action's real-world record (work order / maintenance request / manual status) has not reached COMPLETED yet -- verification compares against real completion, not a plan.");
  }

  const body = (await req.json().catch(() => ({}))) as { kpi_code?: string; direction?: "HIGHER_IS_BETTER" | "LOWER_IS_BETTER" };
  const kpiCode = body.kpi_code ?? "BOILER_DIRECT_EFFICIENCY";
  const direction = body.direction ?? "HIGHER_IS_BETTER";

  const computation = await computeVerification(decisionCase.machine_id, kpiCode, completion.completedAt, direction);

  const now = nowIso();
  await db.sql`UPDATE decision_verifications SET is_latest = false WHERE case_id = ${decisionCase.id} AND is_latest = true`;
  const verificationId = newId();
  await db.sql`
    INSERT INTO decision_verifications (
      id, organization_id, case_id, action_id, kpi_code, completed_at,
      before_period_start, before_period_end, after_period_start, after_period_end,
      before_value, before_points, after_value, after_points, absolute_change, relative_pct_change,
      result, narrative, is_latest, created_at, updated_at, created_by, updated_by
    ) VALUES (
      ${verificationId}, ${decisionCase.organization_id}, ${decisionCase.id}, ${action.id}, ${computation.kpi_code}, ${computation.completed_at},
      ${computation.before_period_start}, ${computation.before_period_end}, ${computation.after_period_start}, ${computation.after_period_end},
      ${computation.before_value}, ${computation.before_points}, ${computation.after_value}, ${computation.after_points}, ${computation.absolute_change}, ${computation.relative_pct_change},
      ${computation.result}, ${computation.narrative}, true, ${now}, ${now}, ${actor.id}, ${actor.id}
    )
  `;

  const impacts = await computeEffectivenessImpacts(
    decisionCase.machine_id,
    computation.before_period_start,
    computation.before_period_end,
    computation.after_period_start,
    computation.after_period_end
  );
  await db.sql`UPDATE decision_effectiveness SET is_latest = false WHERE case_id = ${decisionCase.id} AND is_latest = true`;
  const effectivenessId = newId();
  await db.sql`
    INSERT INTO decision_effectiveness (id, organization_id, case_id, verification_id, production_impact, maintenance_impact, energy_impact, emission_impact, is_latest, created_at, updated_at, created_by, updated_by)
    VALUES (
      ${effectivenessId}, ${decisionCase.organization_id}, ${decisionCase.id}, ${verificationId},
      ${db.sql.json(impacts.production_impact as unknown as object)}, ${db.sql.json(impacts.maintenance_impact as unknown as object)},
      ${db.sql.json(impacts.energy_impact as unknown as object)}, ${db.sql.json(impacts.emission_impact as unknown as object)},
      true, ${now}, ${now}, ${actor.id}, ${actor.id}
    )
  `;

  let issueSummary: string | null = null;
  if (decisionCase.operational_issue_id) {
    const issueRows = await db.sql<{ title: string }>`SELECT title FROM operational_issues WHERE id = ${decisionCase.operational_issue_id}`;
    issueSummary = issueRows[0]?.title ?? null;
  }
  await insertKnowledgeIfConclusive({
    organizationId: decisionCase.organization_id,
    caseId: decisionCase.id,
    verificationId,
    machineId: decisionCase.machine_id,
    caseTitle: decisionCase.title,
    issueSummary,
    actionSummary: `${action.action_type} (Decision Action, status ${action.status})`,
    verification: computation,
  });

  const vRows = await db.sql<DecisionVerificationRow>`SELECT * FROM decision_verifications WHERE id = ${verificationId}`;
  const eRows = await db.sql<DecisionEffectivenessRow>`SELECT * FROM decision_effectiveness WHERE id = ${effectivenessId}`;
  return NextResponse.json(
    { verification: decisionVerificationOut(vRows[0]), effectiveness: decisionEffectivenessOut(eRows[0]) },
    { status: 201 }
  );
});
