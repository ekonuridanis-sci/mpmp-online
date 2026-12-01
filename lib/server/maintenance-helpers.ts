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

export async function getWorkOrderOr404(id: string): Promise<WorkOrderRow> {
  const rows = await db.sql<WorkOrderRow>`SELECT * FROM work_orders WHERE id = ${id}`;
  const w = rows[0];
  if (!w) throw new ApiError(404, "NOT_FOUND", "Work order not found");
  return w;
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
