import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { getPasswordPolicy, validatePasswordLength, isPasswordReused, recordPasswordHistory, hashPassword } from "@/lib/server/password-policy";

interface TargetUserRow {
  id: string;
  organization_id: string | null;
  password_hash: string;
  deleted_at: string | Date | null;
}

// Admin-initiated password reset (batch 16). There is no email/SMTP
// integration anywhere in this codebase (same honest gap the original
// STEP19 report disclosed for Email OTP), so there is no token-link-based
// "forgot password" flow -- an admin sets the new password directly here
// instead. Requires `user.write` (same permission that already gates
// editing a user), and the caller must set the new value themselves and
// relay it to the user out of band; it is never emailed or displayed back.
//
// Unlike self-service change-password, this revokes ALL of the target
// user's sessions (including one they might be using right now) -- an
// admin-forced reset is typically used for a suspected compromise or an
// offboarding step, where "everywhere, immediately" is the correct
// default, not "except wherever they're currently logged in."
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "user.write");
  const orgId = scopeOrgId(actor);
  const rows = await db.sql<TargetUserRow>`SELECT id, organization_id, password_hash, deleted_at FROM users WHERE id = ${params.id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "User not found");
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "User not found");

  const body = (await req.json()) as { new_password?: string };
  if (!body.new_password) return errorResponse(400, "INVALID_BODY", "new_password is required");

  const policy = await getPasswordPolicy(row.organization_id);
  const lengthError = validatePasswordLength(body.new_password, policy);
  if (lengthError) return errorResponse(400, "INVALID_BODY", lengthError);
  if (await isPasswordReused(row.id, body.new_password, policy)) {
    return errorResponse(400, "PASSWORD_REUSED", `Cannot reuse any of this user's last ${policy.historyCount} password(s)`);
  }

  await recordPasswordHistory(row.id, row.password_hash);
  const newHash = await hashPassword(body.new_password);
  const now = nowIso();
  await db.sql`
    UPDATE users SET password_hash = ${newHash}, failed_login_count = 0, locked_until = NULL, updated_at = ${now}, updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  await db.sql`UPDATE user_sessions SET revoked = true, updated_at = ${now} WHERE user_id = ${row.id} AND revoked = false`;

  return new NextResponse(null, { status: 204 });
});
