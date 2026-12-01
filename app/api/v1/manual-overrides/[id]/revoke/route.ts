import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { manualOverrideOut, type ManualOverrideRow } from "@/lib/server/serializers";

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "condition.approve");
  const rows = await db.sql<ManualOverrideRow>`SELECT * FROM manual_overrides WHERE id = ${params.id}`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Manual override not found");

  const orgId = scopeOrgId(actor);
  if (orgId) {
    const machines = await db.sql<{ organization_id: string }>`SELECT organization_id FROM machines WHERE id = ${row.machine_id}`;
    if (!machines[0] || machines[0].organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Manual override not found");
  }
  if (row.status !== "ACTIVE") {
    throw new ApiError(409, "INVALID_TRANSITION", `Cannot revoke from ${row.status}`);
  }

  const now = nowIso();
  await db.sql`UPDATE manual_overrides SET status = 'REVOKED', approved_by = ${actor.id}, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.id}`;
  const updated = await db.sql<ManualOverrideRow>`SELECT * FROM manual_overrides WHERE id = ${row.id}`;
  return NextResponse.json(manualOverrideOut(updated[0]));
});
