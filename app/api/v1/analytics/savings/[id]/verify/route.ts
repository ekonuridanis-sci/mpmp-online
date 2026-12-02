import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { analyticsSavingsRecordOut, type AnalyticsSavingsRecordRow } from "@/lib/server/serializers";
import { getSavingsRecordOr404, assertOrgScope } from "@/lib/server/analytics-helpers";

// The ONLY path anywhere in this codebase that can set tier = VERIFIED.
// Requires non-empty evidence and cannot be called twice -- a savings
// record already VERIFIED 409s rather than silently re-verifying.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.verify_savings");
  const orgId = scopeOrgId(actor);
  const row = await getSavingsRecordOr404(params.id);
  assertOrgScope(orgId, row.organization_id);
  if (row.tier === "VERIFIED") throw new ApiError(409, "ALREADY_VERIFIED", "This savings record has already been verified");

  const body = await req.json();
  if (!body?.evidence || typeof body.evidence !== "string" || body.evidence.trim() === "") {
    throw new ApiError(400, "INVALID_BODY", "evidence (non-empty) is required to verify a savings record");
  }

  const now = nowIso();
  await db.sql`UPDATE analytics_savings_records SET tier = 'VERIFIED', evidence = ${body.evidence}, verified_at = ${now}, verified_by = ${actor.id} WHERE id = ${row.id}`;
  const rows = await db.sql<AnalyticsSavingsRecordRow>`SELECT * FROM analytics_savings_records WHERE id = ${row.id}`;
  return NextResponse.json(analyticsSavingsRecordOut(rows[0]));
});
