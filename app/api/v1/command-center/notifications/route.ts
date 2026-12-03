import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { db } from "@/lib/server/db";
import { notificationEventOut, type NotificationEventRow } from "@/lib/server/serializers";

// A user's own notifications -- no special permission beyond being
// authenticated, same as "my preferences" would be; every user can always
// see what was sent to them.
export const GET = withErrorHandling(async (req) => {
  const actor = await getCurrentUser(req);
  const { searchParams } = new URL(req.url);
  const unreadOnly = searchParams.get("unread_only") === "true";

  const rows = unreadOnly
    ? await db.sql<NotificationEventRow>`SELECT * FROM notification_events WHERE user_id = ${actor.id} AND read_at IS NULL ORDER BY created_at DESC`
    : await db.sql<NotificationEventRow>`SELECT * FROM notification_events WHERE user_id = ${actor.id} ORDER BY created_at DESC LIMIT 100`;
  return NextResponse.json(rows.map(notificationEventOut));
});
