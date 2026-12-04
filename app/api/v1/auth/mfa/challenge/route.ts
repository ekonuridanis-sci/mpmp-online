import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { decodeToken, verifyMfaCode, verifyRecoveryCode } from "@/lib/server/security";
import { createSessionForUser, userOut } from "@/lib/server/auth-helpers";
import { RateLimitError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { checkRateLimit, getClientIp } from "@/lib/server/rate-limit";

// Redeems the short-lived challenge token /auth/login issued for a user
// with ACTIVE MFA (batch 15), plus either a real TOTP code or a single-use
// recovery code, and only then mints a real session -- same response
// shape as a normal /auth/login success.
export const POST = withErrorHandling(async (req) => {
  // batch 18: unlike /auth/login, this endpoint had NO throttling at all
  // -- a real risk given the small search space of a 6-digit TOTP code.
  // A per-IP guard against garbage/flooding requests, checked before
  // even parsing the body.
  const ipCheck = checkRateLimit(`mfa-challenge:${getClientIp(req)}`, 30, 10 * 60_000);
  if (!ipCheck.allowed) {
    throw new RateLimitError("Too many attempts from this address, try again later", ipCheck.retryAfterSeconds);
  }

  const body = (await req.json()) as { challenge_token?: string; code?: string };
  if (!body.challenge_token || !body.code) {
    return errorResponse(400, "INVALID_BODY", "challenge_token and code are required");
  }

  let payload: { sub: string; type?: string };
  try {
    payload = (await decodeToken(body.challenge_token)) as { sub: string; type?: string };
  } catch {
    return errorResponse(401, "INVALID_TOKEN", "Invalid or expired challenge");
  }
  if (payload.type !== "mfa_challenge") {
    return errorResponse(401, "INVALID_TOKEN", "Invalid or expired challenge");
  }

  // The tighter, more important guard: per-VICTIM, so an attacker can't
  // dodge the IP limit above by spreading code guesses across many
  // source IPs against the one challenge_token (and therefore the one
  // user) they're actually targeting.
  const userCheck = checkRateLimit(`mfa-challenge-user:${payload.sub}`, 10, 10 * 60_000);
  if (!userCheck.allowed) {
    throw new RateLimitError("Too many attempts for this account, try again later", userCheck.retryAfterSeconds);
  }

  const rows = await db.sql<{ secret: string; status: string }>`SELECT secret, status FROM mfa_enrollments WHERE user_id = ${payload.sub}`;
  const enrollment = rows[0];
  if (!enrollment || enrollment.status !== "ACTIVE") {
    return errorResponse(409, "MFA_NOT_ACTIVE", "MFA is not active for this account");
  }

  let ok = await verifyMfaCode(enrollment.secret, body.code);
  if (!ok) {
    // Fall back to an unused recovery code (batch 15) -- single-use,
    // marked consumed immediately on a match.
    const codeRows = await db.sql<{ id: string; code_hash: string }>`
      SELECT id, code_hash FROM mfa_recovery_codes WHERE user_id = ${payload.sub} AND used_at IS NULL
    `;
    for (const c of codeRows) {
      if (await verifyRecoveryCode(body.code, c.code_hash)) {
        await db.sql`UPDATE mfa_recovery_codes SET used_at = ${nowIso()} WHERE id = ${c.id}`;
        ok = true;
        break;
      }
    }
  }
  if (!ok) return errorResponse(401, "INVALID_MFA_CODE", "Incorrect code");

  const token = await createSessionForUser(payload.sub, req);
  return NextResponse.json({ access_token: token, user: await userOut(payload.sub) });
});
