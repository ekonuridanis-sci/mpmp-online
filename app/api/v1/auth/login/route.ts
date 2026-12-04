import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { verifyPassword, createMfaChallengeToken } from "@/lib/server/security";
import { RateLimitError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { createSessionForUser, userOut } from "@/lib/server/auth-helpers";
import { getPasswordPolicy } from "@/lib/server/password-policy";
import { checkRateLimit, getClientIp } from "@/lib/server/rate-limit";

interface UserRow {
  id: string;
  organization_id: string | null;
  email: string;
  full_name: string;
  password_hash: string;
  is_active: boolean;
  failed_login_count: number;
  locked_until: string | null;
}

export const POST = withErrorHandling(async (req) => {
  // batch 18: per-account lockout (below) stops guessing ONE account's
  // password, but does nothing against spraying many different emails
  // from one source -- the classic credential-stuffing pattern. This is
  // the complementary per-IP guard, generous enough not to trip a real
  // office/NAT during a normal login rush.
  const ipCheck = checkRateLimit(`login:${getClientIp(req)}`, 30, 10 * 60_000);
  if (!ipCheck.allowed) {
    throw new RateLimitError("Too many login attempts from this address, try again later", ipCheck.retryAfterSeconds);
  }

  let body: { email?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return errorResponse(400, "INVALID_BODY", "Request body must be JSON");
  }
  const email = body.email?.trim();
  const password = body.password;
  if (!email || !password) {
    return errorResponse(400, "INVALID_BODY", "email and password are required");
  }

  const invalidCreds = () => errorResponse(401, "INVALID_CREDENTIALS", "Invalid email or password");

  const rows = await db.sql<UserRow>`
    SELECT id, organization_id, email, full_name, password_hash, is_active, failed_login_count, locked_until
    FROM users WHERE email = ${email}
  `;
  const user = rows[0];
  if (!user || !user.is_active) return invalidCreds();

  if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
    return errorResponse(423, "ACCOUNT_LOCKED", "Account temporarily locked");
  }

  // Lockout threshold/duration (batch 16): previously hardcoded 5
  // failures / 15 minutes inline here; now read from the configurable
  // password policy (system default, overridable per organization).
  const policy = await getPasswordPolicy(user.organization_id);

  const ok = await verifyPassword(password, user.password_hash);
  if (!ok) {
    const newCount = (user.failed_login_count || 0) + 1;
    if (newCount >= policy.maxFailedAttempts) {
      const lockedUntil = new Date(Date.now() + policy.lockoutDurationMinutes * 60 * 1000).toISOString();
      await db.sql`UPDATE users SET failed_login_count = ${newCount}, locked_until = ${lockedUntil}, updated_at = now() WHERE id = ${user.id}`;
    } else {
      await db.sql`UPDATE users SET failed_login_count = ${newCount}, updated_at = now() WHERE id = ${user.id}`;
    }
    return invalidCreds();
  }

  await db.sql`UPDATE users SET failed_login_count = 0, locked_until = NULL, updated_at = now() WHERE id = ${user.id}`;

  // MFA (batch 15): if this user has an ACTIVE enrollment, do not issue a
  // real access token yet -- issue a short-lived challenge token instead
  // and require a second call to /auth/mfa/challenge with a TOTP or
  // recovery code before a session is actually created.
  const mfaRows = await db.sql<{ id: string }>`SELECT id FROM mfa_enrollments WHERE user_id = ${user.id} AND status = 'ACTIVE'`;
  if (mfaRows[0]) {
    const challengeToken = await createMfaChallengeToken(user.id);
    return NextResponse.json({ mfa_required: true, challenge_token: challengeToken });
  }

  const token = await createSessionForUser(user.id, req);
  return NextResponse.json({ access_token: token, user: await userOut(user.id) });
});
