import { ApiError } from "./http";
import { db } from "./db";
import { toDateStr } from "./serializers";

export const REQUEST_TRANSITIONS: Record<string, Set<string>> = {
  SUBMITTED: new Set(["APPROVED", "REJECTED"]),
  APPROVED: new Set(["CONVERTED"]),
};

export const WO_TRANSITIONS: Record<string, Set<string>> = {
  DRAFT: new Set(["SCHEDULED", "CANCELLED"]),
  SCHEDULED: new Set(["IN_PROGRESS", "CANCELLED"]),
  IN_PROGRESS: new Set(["COMPLETED", "CANCELLED"]),
  COMPLETED: new Set(["CLOSED"]),
};

export interface MaintenanceRequestRow {
  id: string;
  machine_id: string;
  source_type: string;
  alert_id: string | null;
  problem_description: string;
  severity: string;
  status: string;
  created_at: string;
}

// Security fix (batch 17, tenant isolation audit): maintenance_requests
// has no organization_id of its own -- its tenant is reached only by
// joining through its machine. Previously no route in this family
// (list, create, approve, convert-to-work-order) checked it at all.
export interface ScopedMaintenanceRequestRow extends MaintenanceRequestRow {
  organization_id: string;
}

export async function getMaintenanceRequestOr404(id: string): Promise<ScopedMaintenanceRequestRow> {
  const rows = await db.sql<ScopedMaintenanceRequestRow>`
    SELECT r.*, m.organization_id
    FROM maintenance_requests r JOIN machines m ON m.id = r.machine_id
    WHERE r.id = ${id}
  `;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Request not found");
  return row;
}

export function assertMaintenanceRequestInScope(orgId: string | null, row: ScopedMaintenanceRequestRow) {
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Request not found");
}

export function reqOut(r: MaintenanceRequestRow) {
  return {
    id: r.id,
    machine_id: r.machine_id,
    source_type: r.source_type,
    alert_id: r.alert_id,
    problem_description: r.problem_description,
    severity: r.severity,
    status: r.status,
    created_at: r.created_at,
  };
}

export interface WorkOrderRow {
  id: string;
  request_id: string | null;
  machine_id: string;
  title: string;
  maintenance_type: string;
  priority: string;
  status: string;
  scheduled_date: string | Date | null;
  notes: string | null;
  created_at: string;
}

// Security fix (batch 17, tenant isolation audit): work_orders has no
// organization_id column of its own -- its tenant is reached only by
// joining through its machine. getWorkOrderOr404 now carries that
// organization_id along (every existing caller already only reads the
// WorkOrderRow fields via woOut/checkTransition, so this is additive),
// and every route in this family now calls assertWorkOrderInScope with
// it. Previously NONE of them did: any authenticated user holding
// maintenance.read/write could read, start, complete, close, or schedule
// another organization's work order just by knowing/guessing its id.
export interface ScopedWorkOrderRow extends WorkOrderRow {
  organization_id: string;
}

export async function getWorkOrderOr404(id: string): Promise<ScopedWorkOrderRow> {
  const rows = await db.sql<ScopedWorkOrderRow>`
    SELECT w.*, m.organization_id
    FROM work_orders w JOIN machines m ON m.id = w.machine_id
    WHERE w.id = ${id}
  `;
  const w = rows[0];
  if (!w) throw new ApiError(404, "NOT_FOUND", "Work order not found");
  return w;
}

export function assertWorkOrderInScope(orgId: string | null, row: ScopedWorkOrderRow) {
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Work order not found");
}

export function checkTransition(currentStatus: string, newStatus: string): void {
  const allowed = WO_TRANSITIONS[currentStatus] ?? new Set<string>();
  if (!allowed.has(newStatus)) {
    throw new ApiError(409, "INVALID_TRANSITION", `Cannot move work order from ${currentStatus} to ${newStatus}`);
  }
}

export function woOut(w: WorkOrderRow) {
  return {
    id: w.id,
    request_id: w.request_id,
    machine_id: w.machine_id,
    title: w.title,
    maintenance_type: w.maintenance_type,
    priority: w.priority,
    status: w.status,
    scheduled_date: toDateStr(w.scheduled_date),
    notes: w.notes,
    created_at: w.created_at,
  };
}
