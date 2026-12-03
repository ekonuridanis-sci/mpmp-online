import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { db, nowIso } from "@/lib/server/db";
import { notificationEventOut, type NotificationEventRow } from "@/lib/server/serializers";

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await getCurrentUser(req);
  const rows = await db.sql<NotificationEventRow>`SELECT * FROM notification_events WHERE id = ${params.id}`;
  const n = rows[0];
  if (!n || n.user_id !== actor.id) return errorResponse(404, "NOT_FOUND", "Notification not found");

  if (!n.read_at) {
    await db.sql`UPDATE notification_events SET read_at = ${nowIso()} WHERE id = ${n.id}`;
  }
  const updated = await db.sql<NotificationEventRow>`SELECT * FROM notification_events WHERE id = ${n.id}`;
  return NextResponse.json(notificationEventOut(updated[0]));
});
