import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db, newId, nowIso } from "@/lib/server/db";
import { decisionEvidenceOut, type DecisionEvidenceRow } from "@/lib/server/serializers";
import { getCaseOr404, assertCaseInScope, CASE_EDITABLE_STATUSES } from "@/lib/server/decision-helpers";

const EVIDENCE_TYPES = ["ALERT", "DIAGNOSTIC_RESULT", "FAILURE_EVENT", "ANALYTICS_RESULT", "ANALYTICS_OPPORTUNITY", "MEASUREMENT", "MANUAL_NOTE"];

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "decision_case.manage");
  const orgId = scopeOrgId(actor);
  const decisionCase = await getCaseOr404(params.id);
  assertCaseInScope(orgId, decisionCase);
  if (!CASE_EDITABLE_STATUSES.has(decisionCase.status)) {
    return errorResponse(409, "NOT_EDITABLE", `Case is ${decisionCase.status}; evidence can only be added while DRAFT or DATA_REQUESTED.`);
  }

  const body = (await req.json()) as { evidence_type?: string; source_id?: string; summary?: string };
  if (!body.evidence_type || !body.summary) return errorResponse(400, "INVALID_BODY", "evidence_type and summary are required");
  if (!EVIDENCE_TYPES.includes(body.evidence_type)) {
    return errorResponse(400, "INVALID_BODY", `evidence_type must be one of ${EVIDENCE_TYPES.join(", ")}`);
  }
  if (body.evidence_type !== "MANUAL_NOTE" && !body.source_id) {
    return errorResponse(400, "INVALID_BODY", "source_id is required for any evidence_type other than MANUAL_NOTE");
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO decision_evidence (id, case_id, evidence_type, source_id, summary, added_at, added_by)
    VALUES (${id}, ${decisionCase.id}, ${body.evidence_type}, ${body.source_id ?? null}, ${body.summary}, ${now}, ${actor.id})
  `;
  const rows = await db.sql<DecisionEvidenceRow>`SELECT * FROM decision_evidence WHERE id = ${id}`;
  return NextResponse.json(decisionEvidenceOut(rows[0]), { status: 201 });
});
