import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { getCurrentUser, requireHumanUser } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { userSessionOut, type UserSessionRow } from "@/lib/server/serializers";

// Self-service: a user's own sessions only (batch 15). No permission
// beyond being authenticated, same precedent as the rest of this batch.
export const GET = withErrorHandling(async (req) => {
  const user = await getCurrentUser(req);
  requireHumanUser(user); // batch 18: an API key has no sessions of its own
  const rows = await db.sql<UserSessionRow>`
    SELECT * FROM user_sessions WHERE user_id = ${user.id} AND revoked = false AND expires_at > now() ORDER BY created_at DESC
  `;
  return NextResponse.json(rows.map((r) => userSessionOut(r, user.sessionJti)));
});
