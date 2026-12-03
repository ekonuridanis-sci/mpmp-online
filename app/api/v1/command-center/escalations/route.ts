import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { db } from "@/lib/server/db";
import { escalationEventOut, type EscalationEventRow } from "@/lib/server/serializers";

export const GET = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "command_center.view");
  const orgId = scopeOrgId(actor);
  const { searchParams } = new URL(req.url);
  const includeResolved = searchParams.get("include_resolved") === "true";

  const rows = orgId
    ? includeResolved
      ? await db.sql<EscalationEventRow>`SELECT * FROM escalation_events WHERE organization_id = ${orgId} ORDER BY triggered_at DESC`
      : await db.sql<EscalationEventRow>`SELECT * FROM escalation_events WHERE organization_id = ${orgId} AND resolved_at IS NULL ORDER BY triggered_at DESC`
    : includeResolved
      ? await db.sql<EscalationEventRow>`SELECT * FROM escalation_events ORDER BY triggered_at DESC`
      : await db.sql<EscalationEventRow>`SELECT * FROM escalation_events WHERE resolved_at IS NULL ORDER BY triggered_at DESC`;
  return NextResponse.json(rows.map(escalationEventOut));
});
