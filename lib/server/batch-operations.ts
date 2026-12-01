// Shared batch validate/calculate logic, used by both the
// /measurement-batches/[id]/validate|calculate routes and the Excel import
// pipeline (which runs every valid row through the same pipeline as manual
// entry, mirroring app/api/v1/imports.py's use of measurements.validate_batch
// / calculate_batch in the Python backend).
import { db, newId, nowIso } from "./db";
import { ApiError, toJsonable } from "./http";
import { getBatchDetail } from "./measurement-helpers";
import { batchOut, type BatchRow } from "./serializers";
import { runAll, type KpiResult } from "./calculations/boiler_v1";
import { runEmission } from "./calculations/emission_v1";
import { evaluateBatch } from "./services/alert_service";

interface ParamDefLite {
  id: string;
  code: string;
  is_required: boolean;
  soft_min: string | null;
  soft_max: string | null;
  hard_min: string | null;
  hard_max: string | null;
}

interface MeasurementLite {
  id: string;
  parameter_definition_id: string;
  value_normalized: string | null;
}

function validateValue(pdef: ParamDefLite, value: number | null): [string, string | null] {
  if (value === null) {
    return pdef.is_required ? ["INVALID", "Required value missing"] : ["VALID", null];
  }
  if (pdef.hard_min !== null && value < parseFloat(pdef.hard_min)) {
    return ["INVALID", `${value} below hard minimum ${pdef.hard_min}`];
  }
  if (pdef.hard_max !== null && value > parseFloat(pdef.hard_max)) {
    return ["INVALID", `${value} above hard maximum ${pdef.hard_max}`];
  }
  if (pdef.soft_min !== null && value < parseFloat(pdef.soft_min)) {
    return ["WARNING", `${value} below typical range (${pdef.soft_min})`];
  }
  if (pdef.soft_max !== null && value > parseFloat(pdef.soft_max)) {
    return ["WARNING", `${value} above typical range (${pdef.soft_max})`];
  }
  return ["VALID", null];
}

export async function validateBatchById(batchId: string) {
  const batchRows = await db.sql<{ id: string; machine_id: string }>`SELECT id, machine_id FROM measurement_batches WHERE id = ${batchId}`;
  const batch = batchRows[0];
  if (!batch) throw new ApiError(404, "NOT_FOUND", "Batch not found");

  const machineRows = await db.sql<{ machine_type_id: string }>`SELECT machine_type_id FROM machines WHERE id = ${batch.machine_id}`;
  const machine = machineRows[0];
  if (!machine) throw new ApiError(404, "NOT_FOUND", "Machine not found");

  const pdefRows = await db.sql<ParamDefLite>`
    SELECT id, code, is_required, soft_min, soft_max, hard_min, hard_max
    FROM parameter_definitions WHERE machine_type_id = ${machine.machine_type_id}
  `;
  const pdefsById = new Map(pdefRows.map((p) => [p.id, p]));

  const measurements = await db.sql<MeasurementLite>`
    SELECT id, parameter_definition_id, value_normalized FROM measurements WHERE batch_id = ${batchId}
  `;
  const measuredIds = new Set(measurements.map((m) => m.parameter_definition_id));

  let hasInvalid = false;
  for (const m of measurements) {
    const pdef = pdefsById.get(m.parameter_definition_id);
    if (!pdef) continue;
    const value = m.value_normalized !== null ? parseFloat(m.value_normalized) : null;
    const [status, msg] = validateValue(pdef, value);
    await db.sql`UPDATE measurements SET validation_status = ${status}, validation_messages = ${msg}, updated_at = now() WHERE id = ${m.id}`;
    if (status === "INVALID") hasInvalid = true;
  }

  const missingRequired = pdefRows.filter((p) => p.is_required && !measuredIds.has(p.id));
  if (missingRequired.length > 0) hasInvalid = true;

  const newStatus = hasInvalid ? "INVALID" : "VALIDATED";
  await db.sql`UPDATE measurement_batches SET status = ${newStatus}, updated_at = now() WHERE id = ${batchId}`;

  const detail = await getBatchDetail(batchId);
  return { ...detail, missing_required: missingRequired.map((p) => p.code) };
}

export async function calculateBatchById(batchId: string) {
  const batchRows = await db.sql<BatchRow>`SELECT * FROM measurement_batches WHERE id = ${batchId}`;
  const batch = batchRows[0];
  if (!batch) throw new ApiError(404, "NOT_FOUND", "Batch not found");
  if (batch.status !== "VALIDATED" && batch.status !== "CALCULATED") {
    throw new ApiError(409, "NOT_VALIDATED", "Batch must be validated before calculations can run");
  }

  const machineRows = await db.sql<{ id: string; machine_type_id: string; rated_capacity: string | null }>`
    SELECT id, machine_type_id, rated_capacity FROM machines WHERE id = ${batch.machine_id}
  `;
  const machine = machineRows[0];
  if (!machine) throw new ApiError(404, "NOT_FOUND", "Machine not found");

  const pdefRows = await db.sql<{ id: string; code: string }>`
    SELECT id, code FROM parameter_definitions WHERE machine_type_id = ${machine.machine_type_id}
  `;
  const codeById = new Map(pdefRows.map((p) => [p.id, p.code]));

  const measurements = await db.sql<{ parameter_definition_id: string; value_normalized: string | null }>`
    SELECT parameter_definition_id, value_normalized FROM measurements WHERE batch_id = ${batchId}
  `;
  const inputs: Record<string, number> = {};
  for (const m of measurements) {
    const code = codeById.get(m.parameter_definition_id);
    if (code && m.value_normalized !== null) {
      inputs[code] = parseFloat(m.value_normalized);
    }
  }

  const ratedCapacity = machine.rated_capacity !== null ? parseFloat(machine.rated_capacity) : null;
  let results: KpiResult[] = runAll(inputs, ratedCapacity);

  const fuelEnergyResult = results.find((r) => r.kpi_code === "BOILER_FUEL_ENERGY_INPUT" && r.status === "CALCULATED");
  const fuelEnergyGj = fuelEnergyResult ? fuelEnergyResult.value : null;
  const emissionResults = await runEmission(inputs.fuel_type ?? null, fuelEnergyGj);
  results = [...results, ...emissionResults];

  await db.sql`UPDATE calculation_results SET is_latest = false WHERE batch_id = ${batchId} AND is_latest = true`;

  const now = nowIso();
  for (const r of results) {
    await db.sql`
      INSERT INTO calculation_results (id, batch_id, machine_id, kpi_code, engine_key, version, status, value, unit, message, trace, is_latest, is_demo, created_at, updated_at)
      VALUES (${newId()}, ${batchId}, ${machine.id}, ${r.kpi_code}, ${r.engine_key}, ${r.version}, ${r.status},
              ${r.value}, ${r.unit}, ${r.message}, ${JSON.stringify(toJsonable(r.trace))}, true, ${batch.is_demo}, ${now}, ${now})
    `;
  }

  await db.sql`UPDATE measurement_batches SET status = 'CALCULATED', updated_at = now() WHERE id = ${batchId}`;
  await evaluateBatch(machine.id, batchId, results);

  const updatedBatchRows = await db.sql<BatchRow>`SELECT * FROM measurement_batches WHERE id = ${batchId}`;
  return {
    batch: batchOut(updatedBatchRows[0]),
    results: results.map((r) => ({ kpi_code: r.kpi_code, status: r.status, value: r.value, unit: r.unit, message: r.message })),
  };
}
