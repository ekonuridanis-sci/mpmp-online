import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { db, newId, nowIso } from "@/lib/server/db";
import { getCurrentUser, requireHumanUser } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { generateMfaSecret, buildMfaOtpauthUri } from "@/lib/server/security";

// Self-service MFA enrollment (batch 15) -- no permission beyond being
// authenticated, same precedent as every other self-service endpoint in
// this batch. Re-enrolling while ACTIVE is rejected: disable first
// (requires password re-entry, see /mfa/disable) -- migration deviation #3.
export const POST = withErrorHandling(async (req) => {
  const user = await getCurrentUser(req);
  requireHumanUser(user); // batch 18: MFA is a human-identity concept, not an API key one

  const existing = await db.sql<{ status: string }>`SELECT status FROM mfa_enrollments WHERE user_id = ${user.id}`;
  if (existing[0]?.status === "ACTIVE") {
    return errorResponse(409, "ALREADY_ENROLLED", "MFA is already active -- disable it first to re-enroll");
  }

  const secret = generateMfaSecret();
  const otpauthUri = buildMfaOtpauthUri(user.email, secret);
  const qrCodeDataUrl = await QRCode.toDataURL(otpauthUri);

  const now = nowIso();
  if (existing[0]) {
    await db.sql`UPDATE mfa_enrollments SET secret = ${secret}, status = 'PENDING', enrolled_at = ${now}, verified_at = NULL, disabled_at = NULL, updated_at = ${now} WHERE user_id = ${user.id}`;
  } else {
    await db.sql`
      INSERT INTO mfa_enrollments (id, user_id, secret, status, enrolled_at, created_at, updated_at)
      VALUES (${newId()}, ${user.id}, ${secret}, 'PENDING', ${now}, ${now}, ${now})
    `;
  }

  return NextResponse.json({ secret, otpauth_uri: otpauthUri, qr_code_data_url: qrCodeDataUrl });
});
