import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { maintenanceRecommendationOut, type MaintenanceRecommendationRow } from "@/lib/server/serializers";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "condition.view");
  const orgId = scopeOrgId(user);
  const rows = orgId
    ? await db.sql<MaintenanceRecommendationRow>`SELECT * FROM maintenance_recommendations WHERE organization_id = ${orgId} ORDER BY created_at DESC`
    : await db.sql<MaintenanceRecommendationRow>`SELECT * FROM maintenance_recommendations ORDER BY created_at DESC`;
  return NextResponse.json(rows.map(maintenanceRecommendationOut));
});

// Deliberate deviation from the original: the original platform never
// exposes a manual-create endpoint for recommendations -- they are only
// ever produced by the condition-assessment scoring engine (7+ tables:
// ConditionParameter/MachineCriticalityAssessment/OperatingRegime/
// SensorHealth/ConditionIndicator/ConditionAssessment/
// ConditionScoreComponent), which is out of scope for this batch. This
// endpoint lets an engineer log a recommendation by hand instead, so the
// review -> approve -> maintenance-request workflow is still reachable
// and testable end to end.
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "condition.write");
  const body = (await req.json()) as {
    machine_id?: string;
    organization_id?: string;
    condition_rule_id?: string;
    recommended_action?: string;
    urgency?: string;
  };
  if (!body.machine_id || !body.recommended_action || !body.urgency) {
    return errorResponse(400, "INVALID_BODY", "machine_id, recommended_action and urgency are required");
  }

  const orgId = scopeOrgId(actor);
  const isSuperAdmin = actor.roles.includes("SUPER_ADMIN");
  let organizationId: string;
  if (isSuperAdmin) {
    if (!body.organization_id) return errorResponse(400, "INVALID_BODY", "organization_id is required");
    organizationId = body.organization_id;
  } else {
    if (body.organization_id && body.organization_id !== orgId) {
      throw new ApiError(403, "FORBIDDEN", "Cannot create a recommendation outside your own organization");
    }
    organizationId = orgId as string;
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO maintenance_recommendations (id, machine_id, organization_id, condition_rule_id, recommended_action, urgency, status, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${body.machine_id}, ${organizationId}, ${body.condition_rule_id ?? null}, ${body.recommended_action}, ${body.urgency}, 'PROPOSED', false, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<MaintenanceRecommendationRow>`SELECT * FROM maintenance_recommendations WHERE id = ${id}`;
  return NextResponse.json(maintenanceRecommendationOut(rows[0]), { status: 201 });
});
