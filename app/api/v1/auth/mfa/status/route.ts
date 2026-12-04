import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getCurrentUser, requireHumanUser } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";

export const GET = withErrorHandling(async (req) => {
  const user = await getCurrentUser(req);
  requireHumanUser(user); // batch 18: MFA is a human-identity concept, not an API key one
  const rows = await db.sql<{ status: string }>`SELECT status FROM mfa_enrollments WHERE user_id = ${user.id}`;
  return NextResponse.json({ status: rows[0]?.status ?? "NONE" });
});
