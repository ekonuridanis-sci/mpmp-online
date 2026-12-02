import { db, newId } from "./db";

/**
 * Appends one row to the audit_logs table. See the migration's deviation
 * notes: this is called from the Data Sources/Data Tags routes added in
 * this batch, not retroactively from every route in the app, so the log
 * starts out near-empty and grows only from here forward.
 */
export async function writeAuditLog(params: {
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  oldValue?: unknown;
  newValue?: unknown;
  reason?: string | null;
}): Promise<void> {
  const id = newId();
  await db.sql`
    INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, old_value, new_value, reason)
    VALUES (
      ${id}, ${params.actorUserId}, ${params.action}, ${params.entityType}, ${params.entityId ?? null},
      ${params.oldValue !== undefined ? JSON.stringify(params.oldValue) : null},
      ${params.newValue !== undefined ? JSON.stringify(params.newValue) : null},
      ${params.reason ?? null}
    )
  `;
}
