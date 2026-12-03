import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getCurrentUser } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";

export const GET = withErrorHandling(async (req) => {
  const user = await getCurrentUser(req);
  const rows = await db.sql<{ status: string }>`SELECT status FROM mfa_enrollments WHERE user_id = ${user.id}`;
  return NextResponse.json({ status: rows[0]?.status ?? "NONE" });
});
