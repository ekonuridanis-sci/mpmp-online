import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { getCurrentUser, requireHumanUser } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";

// Revokes exactly the session the current bearer token belongs to (batch
// 15) -- previously "logging out" only ever meant the frontend forgetting
// the token client-side; the token itself remained valid server-side
// until its 60-minute expiry. Now the server actually invalidates it.
export const POST = withErrorHandling(async (req) => {
  const user = await getCurrentUser(req);
  requireHumanUser(user); // batch 18: an API key has no user_sessions row to revoke
  await db.sql`UPDATE user_sessions SET revoked = true, updated_at = ${nowIso()} WHERE jti = ${user.sessionJti}`;
  return new NextResponse(null, { status: 204 });
});
