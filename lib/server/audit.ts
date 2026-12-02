import { db, newId, nowIso } from "./db";

/**
 * Appends one row to the audit_logs table (already shipped in the base
 * init schema -- see the migration's deviation notes for the schema
 * mismatch discovered on this batch's first deploy attempt). Called from
 * the Data Sources/Data Tags routes added in this batch, not
 * retroactively from every route in the app, so the log starts out
 * near-empty (whatever test/demo data already exists) and grows only
 * from here forward.
 */
export async function writeAuditLog(params: {
  actorUserId: string | null;
  organizationId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  oldValue?: unknown;
  newValue?: unknown;
  reason?: string | null;
}): Promise<void> {
  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO audit_logs (
      id, actor_id, organization_id, action, entity_type, entity_id,
      old_values, new_values, reason, created_at, updated_at, created_by, updated_by
    )
    VALUES (
      ${id}, ${params.actorUserId}, ${params.organizationId ?? null}, ${params.action}, ${params.entityType}, ${params.entityId ?? null},
      ${params.oldValue !== undefined ? JSON.stringify(params.oldValue) : null},
      ${params.newValue !== undefined ? JSON.stringify(params.newValue) : null},
      ${params.reason ?? null}, ${now}, ${now}, ${params.actorUserId}, ${params.actorUserId}
    )
  `;
}
