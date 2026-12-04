import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { getCurrentUser, requireHumanUser } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling, RateLimitError } from "@/lib/server/http";
import { getPasswordPolicy, validatePasswordLength, isPasswordReused, recordPasswordHistory, hashPassword, verifyPassword } from "@/lib/server/password-policy";
import { checkRateLimit, getClientIp } from "@/lib/server/rate-limit";

// Self-service password change (batch 16) -- there was previously NO way
// for a user to change their own password after account creation. Requires
// the current password (proves the caller actually holds the account, not
// just a live access token). Revokes every OTHER active session on success
// (same "log out everywhere else" semantics as /auth/sessions/revoke-others)
// but deliberately leaves the CURRENT session alone so the user isn't
// logged out of the very request they just used to change their password --
// a disclosed choice, different from an admin-initiated reset (see
// users/[id]/reset-password, which revokes ALL sessions including any the
// user is using right now).
export const POST = withErrorHandling(async (req) => {
  const user = await getCurrentUser(req);
  requireHumanUser(user); // batch 18: an API key has no password of its own

  // batch 18: this route has no account-lockout equivalent (unlike
  // /auth/login) -- a stolen-but-live access token could otherwise be
  // used to brute-force the current_password check indefinitely. Keyed
  // by IP + user so one caller guessing against one account can't be
  // drowned out by unrelated traffic to this same route.
  const rl = checkRateLimit(`change-password:${getClientIp(req)}:${user.id}`, 10, 15 * 60_000);
  if (!rl.allowed) {
    throw new RateLimitError("Too many password change attempts, try again later", rl.retryAfterSeconds);
  }

  const body = (await req.json()) as { current_password?: string; new_password?: string };
  if (!body.current_password || !body.new_password) {
    return errorResponse(400, "INVALID_BODY", "current_password and new_password are required");
  }

  const rows = await db.sql<{ password_hash: string }>`SELECT password_hash FROM users WHERE id = ${user.id}`;
  const current = rows[0];
  if (!current) return errorResponse(401, "UNAUTHENTICATED", "User not found");

  const ok = await verifyPassword(body.current_password, current.password_hash);
  if (!ok) return errorResponse(401, "INVALID_CREDENTIALS", "Current password is incorrect");

  const policy = await getPasswordPolicy(user.organization_id);
  const lengthError = validatePasswordLength(body.new_password, policy);
  if (lengthError) return errorResponse(400, "INVALID_BODY", lengthError);
  if (await isPasswordReused(user.id, body.new_password, policy)) {
    return errorResponse(400, "PASSWORD_REUSED", `Cannot reuse any of your last ${policy.historyCount} password(s)`);
  }

  await recordPasswordHistory(user.id, current.password_hash);
  const newHash = await hashPassword(body.new_password);
  const now = nowIso();
  await db.sql`UPDATE users SET password_hash = ${newHash}, updated_at = ${now} WHERE id = ${user.id}`;
  await db.sql`
    UPDATE user_sessions SET revoked = true, updated_at = ${now}
    WHERE user_id = ${user.id} AND jti != ${user.sessionJti} AND revoked = false
  `;

  return new NextResponse(null, { status: 204 });
});
