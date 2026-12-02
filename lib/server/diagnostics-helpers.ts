import { ApiError } from "./http";
import { db, newId } from "./db";
import type { DiagnosticRuleRow, DiagnosticResultRow, MachineRow } from "./serializers";

export const DIAGNOSTIC_RESULT_TRANSITIONS: Record<string, Set<string>> = {
  OPEN: new Set(["ACKNOWLEDGED", "IN_PROGRESS", "RESOLVED"]),
  ACKNOWLEDGED: new Set(["IN_PROGRESS", "RESOLVED"]),
  IN_PROGRESS: new Set(["RESOLVED"]),
};

export function checkDiagnosticResultTransition(currentStatus: string, newStatus: string): void {
  const allowed = DIAGNOSTIC_RESULT_TRANSITIONS[currentStatus] ?? new Set<string>();
  if (!allowed.has(newStatus)) {
    throw new ApiError(409, "INVALID_TRANSITION", `Cannot move diagnostic result from ${currentStatus} to ${newStatus}`);
  }
}

export async function getDiagnosticRuleOr404(id: string): Promise<DiagnosticRuleRow> {
  const rows = await db.sql<DiagnosticRuleRow>`SELECT * FROM diagnostic_rules WHERE id = ${id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Diagnostic rule not found");
  return row;
}

export async function getDiagnosticResultOr404(id: string): Promise<DiagnosticResultRow> {
  const rows = await db.sql<DiagnosticResultRow>`SELECT * FROM diagnostic_results WHERE id = ${id}`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Diagnostic result not found");
  return row;
}

export function assertDiagnosticResultInScope(orgId: string | null, row: DiagnosticResultRow) {
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Diagnostic result not found");
}

export async function getMachineOr404(id: string): Promise<MachineRow> {
  const rows = await db.sql<MachineRow>`SELECT * FROM machines WHERE id = ${id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Machine not found");
  return row;
}

export function assertMachineInScope(orgId: string | null, row: MachineRow) {
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Machine not found");
}

export interface ScopedAlertRow {
  id: string;
  rule_id: string;
  machine_id: string;
  status: string;
  organization_id: string;
}

export async function getAlertOr404(id: string): Promise<ScopedAlertRow> {
  const rows = await db.sql<ScopedAlertRow>`
    SELECT a.id, a.rule_id, a.machine_id, a.status, m.organization_id
    FROM alerts a JOIN machines m ON m.id = a.machine_id
    WHERE a.id = ${id}
  `;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Alert not found");
  return row;
}

export function assertAlertInScope(orgId: string | null, row: ScopedAlertRow) {
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Alert not found");
}

export async function writeMachineEvent(params: {
  machineId: string;
  organizationId: string;
  eventType: string;
  title: string;
  description?: string | null;
  data?: unknown;
  alertId?: string | null;
  diagnosticResultId?: string | null;
}): Promise<void> {
  const id = newId();
  await db.sql`
    INSERT INTO machine_events (
      id, machine_id, organization_id, event_type, occurred_at, title, description, data, alert_id, diagnostic_result_id, is_demo
    ) VALUES (
      ${id}, ${params.machineId}, ${params.organizationId}, ${params.eventType}, now(), ${params.title}, ${params.description ?? null},
      ${params.data !== undefined ? JSON.stringify(params.data) : null}, ${params.alertId ?? null}, ${params.diagnosticResultId ?? null}, false
    )
  `;
}
