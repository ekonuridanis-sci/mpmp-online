import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { getCurrentUser, requireHumanUser } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";

// Revoke one of the current user's own sessions (batch 15). A user can
// never revoke someone else's session through this route -- scoped to
// user_id = self in the WHERE clause, not just checked after the fact.
export const DELETE = withErrorHandling(async (req, { params }) => {
  const user = await getCurrentUser(req);
  requireHumanUser(user); // batch 18: an API key has no sessions of its own
  const rows = await db.sql<{ id: string }>`SELECT id FROM user_sessions WHERE id = ${params.id} AND user_id = ${user.id}`;
  if (!rows[0]) throw new ApiError(404, "NOT_FOUND", "Session not found");

  await db.sql`UPDATE user_sessions SET revoked = true, updated_at = ${nowIso()} WHERE id = ${params.id}`;
  return new NextResponse(null, { status: 204 });
});
