import { db } from "./db";
import { batchOut, measurementOut, type BatchRow, type MeasurementRow } from "./serializers";

export async function getBatchDetail(batchId: string) {
  const batchRows = await db.sql<BatchRow>`SELECT * FROM measurement_batches WHERE id = ${batchId}`;
  const b = batchRows[0];
  if (!b) return null;
  const measurements = await db.sql<MeasurementRow>`SELECT * FROM measurements WHERE batch_id = ${batchId}`;
  return { ...batchOut(b), measurements: measurements.map(measurementOut) };
}
