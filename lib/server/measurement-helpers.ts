import { db } from "./db";
import { ApiError } from "./http";
import { batchOut, measurementOut, type BatchRow, type MeasurementRow } from "./serializers";

export async function getBatchDetail(batchId: string) {
  const batchRows = await db.sql<BatchRow>`SELECT * FROM measurement_batches WHERE id = ${batchId}`;
  const b = batchRows[0];
  if (!b) return null;
  const measurements = await db.sql<MeasurementRow>`SELECT * FROM measurements WHERE batch_id = ${batchId}`;
  return { ...batchOut(b), measurements: measurements.map(measurementOut) };
}

// Security fix (batch 17, tenant isolation audit): measurement_batches has
// no organization_id column of its own -- its tenant is reached only by
// joining through its machine. Every route in this family (list, create,
// detail, calculate, lock, submit measurements, validate) previously had
// NO org scoping anywhere, meaning any authenticated user holding
// measurement.read/write could read, calculate, lock, or even submit
// fabricated readings into another organization's batches just by
// knowing/guessing a batch id. These two helpers give every route in the
// family one consistent, correct way to check that.
export interface ScopedBatchRow {
  id: string;
  machine_id: string;
  status: string;
  organization_id: string;
}

export async function getBatchOr404(id: string): Promise<ScopedBatchRow> {
  const rows = await db.sql<ScopedBatchRow>`
    SELECT b.id, b.machine_id, b.status, m.organization_id
    FROM measurement_batches b JOIN machines m ON m.id = b.machine_id
    WHERE b.id = ${id}
  `;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Batch not found");
  return row;
}

export function assertBatchInScope(orgId: string | null, row: ScopedBatchRow) {
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Batch not found");
}
