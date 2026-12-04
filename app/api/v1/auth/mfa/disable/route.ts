import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { getCurrentUser, requireHumanUser } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { verifyPassword } from "@/lib/server/security";

// Requires current password re-entry (batch 15) -- a stolen-but-not-
// fully-compromised bearer token alone cannot turn off a user's own MFA.
export const POST = withErrorHandling(async (req) => {
  const user = await getCurrentUser(req);
  requireHumanUser(user); // batch 18: MFA is a human-identity concept, not an API key one
  const body = (await req.json()) as { password?: string };
  if (!body.password) return errorResponse(400, "INVALID_BODY", "password is required");

  const rows = await db.sql<{ password_hash: string }>`SELECT password_hash FROM users WHERE id = ${user.id}`;
  const ok = rows[0] && (await verifyPassword(body.password, rows[0].password_hash));
  if (!ok) return errorResponse(401, "INVALID_CREDENTIALS", "Incorrect password");

  const now = nowIso();
  await db.sql`UPDATE mfa_enrollments SET status = 'DISABLED', disabled_at = ${now}, updated_at = ${now} WHERE user_id = ${user.id}`;
  await db.sql`DELETE FROM mfa_recovery_codes WHERE user_id = ${user.id}`;

  return NextResponse.json({ status: "DISABLED" });
});
