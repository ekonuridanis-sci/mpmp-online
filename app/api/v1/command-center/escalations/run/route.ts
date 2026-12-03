import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { evaluateEscalationRules } from "@/lib/server/escalation-helpers";
import { createNotification } from "@/lib/server/notification-helpers";

// Computed-on-read evaluation, run on demand (same pattern as batch 12's
// own POST /command-center/priority/run) -- idempotent via the partial
// unique index on (rule_id, subject_key) WHERE resolved_at IS NULL:
// re-running against unchanged state produces 0 new events, verified by
// this batch's local smoke test.
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "command_center.manage");
  const orgId = scopeOrgId(actor);
  if (!orgId) return errorResponse(400, "ORG_REQUIRED", "A Super Admin must run escalation evaluation through an organization-scoped account.");

  const newEvents = await evaluateEscalationRules(orgId);
  for (const ev of newEvents) {
    await createNotification({
      orgId,
      permissionCode: "command_center.manage",
      eventType: "ESCALATION_TRIGGERED",
      subjectType: "escalation_event",
      subjectId: ev.id,
      title: "An escalation was triggered",
      body: ev.message,
    });
  }
  return NextResponse.json({ new_events: newEvents.length });
});
