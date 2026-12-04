import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { getCurrentUser, requireHumanUser } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";

// "Log out everywhere else" (batch 15) -- revokes every active session of
// the current user except the one making this request.
export const POST = withErrorHandling(async (req) => {
  const user = await getCurrentUser(req);
  requireHumanUser(user); // batch 18: an API key has no sessions of its own
  const result = await db.sql<{ id: string }>`
    UPDATE user_sessions SET revoked = true, updated_at = ${nowIso()}
    WHERE user_id = ${user.id} AND jti != ${user.sessionJti} AND revoked = false
    RETURNING id
  `;
  return NextResponse.json({ revoked_count: result.length });
});
