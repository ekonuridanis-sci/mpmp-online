// Notification events (batch 14, STEP17 Phase C equivalent). Honestly
// distinguishes genuinely-available IN_APP (a row the user can read via
// GET /command-center/notifications) from channels this checkout has no
// outbound send infrastructure for at all -- EMAIL/SMS/PUSH/WEBHOOK rows
// are simply never created (migration header deviation #10), not faked
// as attempted-and-failed.
import { db, newId, nowIso } from "./db";

export const NOTIFICATION_EVENT_TYPES = ["CASE_SUBMITTED", "CASE_DECIDED", "ESCALATION_TRIGGERED"] as const;

// Users in this org who hold the given permission directly through a
// role, plus every SUPER_ADMIN (organization_id IS NULL, implicitly holds
// every permission) -- the same resolution auth-helpers.ts's
// hasPermission() uses, just evaluated for a set of users instead of one.
async function findTargetUsers(orgId: string, permissionCode: string): Promise<string[]> {
  const rows = await db.sql<{ id: string }>`
    SELECT DISTINCT u.id FROM users u
    JOIN user_roles ur ON ur.user_id = u.id
    JOIN roles r ON r.id = ur.role_id
    LEFT JOIN role_permissions rp ON rp.role_id = r.id
    LEFT JOIN permissions p ON p.id = rp.permission_id
    WHERE u.is_active = true
      AND ((u.organization_id = ${orgId} AND p.code = ${permissionCode}) OR r.code = 'SUPER_ADMIN')
  `;
  return rows.map((r) => r.id);
}

// Single-user targeting (e.g. the case's own creator being told of a
// decision), same idempotency guard as the permission-broadcast version.
export async function createNotificationForUser(params: {
  orgId: string;
  userId: string;
  eventType: (typeof NOTIFICATION_EVENT_TYPES)[number];
  subjectType: string;
  subjectId: string;
  title: string;
  body: string | null;
}): Promise<boolean> {
  const existing = await db.sql<{ id: string }>`
    SELECT id FROM notification_events
    WHERE user_id = ${params.userId} AND event_type = ${params.eventType} AND subject_type = ${params.subjectType} AND subject_id = ${params.subjectId}
  `;
  if (existing.length > 0) return false;
  await db.sql`
    INSERT INTO notification_events (id, organization_id, user_id, event_type, channel, dispatch_status, subject_type, subject_id, title, body, created_at)
    VALUES (${newId()}, ${params.orgId}, ${params.userId}, ${params.eventType}, 'IN_APP', 'DISPATCHED', ${params.subjectType}, ${params.subjectId}, ${params.title}, ${params.body}, ${nowIso()})
  `;
  return true;
}

export async function createNotification(params: {
  orgId: string;
  permissionCode: string;
  eventType: (typeof NOTIFICATION_EVENT_TYPES)[number];
  subjectType: string;
  subjectId: string;
  title: string;
  body: string | null;
}): Promise<number> {
  const userIds = await findTargetUsers(params.orgId, params.permissionCode);
  const now = nowIso();
  let created = 0;
  for (const userId of userIds) {
    const existing = await db.sql<{ id: string }>`
      SELECT id FROM notification_events
      WHERE user_id = ${userId} AND event_type = ${params.eventType} AND subject_type = ${params.subjectType} AND subject_id = ${params.subjectId}
    `;
    if (existing.length > 0) continue; // don't re-notify the same user for the same event on the same subject
    await db.sql`
      INSERT INTO notification_events (id, organization_id, user_id, event_type, channel, dispatch_status, subject_type, subject_id, title, body, created_at)
      VALUES (${newId()}, ${params.orgId}, ${userId}, ${params.eventType}, 'IN_APP', 'DISPATCHED', ${params.subjectType}, ${params.subjectId}, ${params.title}, ${params.body}, ${now})
    `;
    created++;
  }
  return created;
}
