import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { maintenanceRecommendationOut } from "@/lib/server/serializers";
import { getRecommendationOr404, assertRecommendationInScope, checkRecommendationTransition } from "@/lib/server/condition-helpers";

// Deliberate deviation from the original: the original has two separate
// steps (approve, then convert-to-request). This ported platform
// condenses them into one Approve action that both marks the
// recommendation approved and creates the real maintenance_requests row
// in the same step (reusing the EXISTING maintenance_requests table from
// the Maintenance module), since a standalone "approved but not yet
// converted" state has no further UI of its own here.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "condition.approve");
  const row = await getRecommendationOr404(params.id);
  assertRecommendationInScope(scopeOrgId(actor), row);
  checkRecommendationTransition(row.status, "APPROVED");

  const now = nowIso();
  const requestId = newId();
  await db.sql`
    INSERT INTO maintenance_requests (id, machine_id, source_type, alert_id, problem_description, severity, status, requested_by, created_at, updated_at, created_by, updated_by)
    VALUES (${requestId}, ${row.machine_id}, 'CONDITION_MONITORING', NULL, ${row.recommended_action}, ${row.urgency}, 'SUBMITTED', ${actor.id}, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  await db.sql`
    UPDATE maintenance_recommendations SET
      status = 'CONVERTED_TO_REQUEST',
      approved_by = ${actor.id},
      approved_at = ${now},
      maintenance_request_id = ${requestId},
      updated_at = ${now},
      updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  const updated = await getRecommendationOr404(row.id);
  return NextResponse.json(maintenanceRecommendationOut(updated));
});
