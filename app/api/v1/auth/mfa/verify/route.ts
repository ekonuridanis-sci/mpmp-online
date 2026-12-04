import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { getCurrentUser, requireHumanUser } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { verifyMfaCode, generateRecoveryCodes, hashRecoveryCode } from "@/lib/server/security";

// Completes enrollment (batch 15): verifies a real TOTP code against the
// PENDING secret, flips it to ACTIVE, and generates 8 recovery codes --
// returned in PLAINTEXT exactly once in this response; only their bcrypt
// hashes are ever stored.
export const POST = withErrorHandling(async (req) => {
  const user = await getCurrentUser(req);
  requireHumanUser(user); // batch 18: MFA is a human-identity concept, not an API key one
  const body = (await req.json()) as { code?: string };
  if (!body.code) return errorResponse(400, "INVALID_BODY", "code is required");

  const rows = await db.sql<{ secret: string; status: string }>`SELECT secret, status FROM mfa_enrollments WHERE user_id = ${user.id}`;
  const enrollment = rows[0];
  if (!enrollment || enrollment.status !== "PENDING") {
    return errorResponse(409, "NO_PENDING_ENROLLMENT", "No pending MFA enrollment to verify -- call /auth/mfa/enroll first");
  }

  const ok = await verifyMfaCode(enrollment.secret, body.code);
  if (!ok) return errorResponse(401, "INVALID_MFA_CODE", "Incorrect code");

  const now = nowIso();
  await db.sql`UPDATE mfa_enrollments SET status = 'ACTIVE', verified_at = ${now}, updated_at = ${now} WHERE user_id = ${user.id}`;
  await db.sql`DELETE FROM mfa_recovery_codes WHERE user_id = ${user.id}`;

  const codes = generateRecoveryCodes();
  for (const code of codes) {
    const hash = await hashRecoveryCode(code);
    await db.sql`INSERT INTO mfa_recovery_codes (id, user_id, code_hash, created_at) VALUES (${newId()}, ${user.id}, ${hash}, ${now})`;
  }

  return NextResponse.json({ status: "ACTIVE", recovery_codes: codes });
});
