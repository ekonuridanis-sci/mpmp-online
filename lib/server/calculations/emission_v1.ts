// Ported from the Python backend's app/calculations/emission_v1.py --
// simplified Scope 1 stationary-combustion emission calculation.
import { db } from "../db";
import type { KpiStatus } from "./boiler_v1";

export interface EmissionResult {
  kpi_code: string;
  engine_key: string;
  version: string;
  status: KpiStatus;
  value: number | null;
  unit: string | null;
  message: string | null;
  trace: Record<string, unknown>;
}

interface EmissionFactorRow {
  fuel_type_code: number;
  fuel_name: string;
  co2_kg_per_gj: string;
  ch4_kg_per_gj: string;
  n2o_kg_per_gj: string;
  gwp_ch4: string;
  gwp_n2o: string;
  is_demo: boolean;
}

export async function runEmission(
  fuelTypeCode: number | null,
  fuelEnergyInputGj: number | null
): Promise<EmissionResult[]> {
  const results: EmissionResult[] = [];

  function push(
    code: string,
    status: KpiStatus,
    value: number | null = null,
    unit: string | null = null,
    message: string | null = null,
    trace: Record<string, unknown> | null = null
  ) {
    results.push({
      kpi_code: code,
      engine_key: `emission.${code.toLowerCase()}`,
      version: "1.0.0",
      status,
      value,
      unit,
      message,
      trace: trace || {},
    });
  }

  if (fuelEnergyInputGj === null) {
    push("EMISSION_CO2E", "INSUFFICIENT_DATA", null, null, "Missing fuel energy input (requires BOILER_FUEL_ENERGY_INPUT)");
    return results;
  }
  if (fuelTypeCode === null) {
    push("EMISSION_CO2E", "INSUFFICIENT_DATA", null, null, "Missing fuel_type");
    return results;
  }

  const rows = await db.sql<EmissionFactorRow>`
    SELECT fuel_type_code, fuel_name, co2_kg_per_gj, ch4_kg_per_gj, n2o_kg_per_gj, gwp_ch4, gwp_n2o, is_demo
    FROM emission_factors WHERE fuel_type_code = ${Math.trunc(fuelTypeCode)}
  `;
  const factor = rows[0];
  if (!factor) {
    push("EMISSION_CO2E", "INSUFFICIENT_DATA", null, null, `No emission factor configured for fuel_type_code=${Math.trunc(fuelTypeCode)}`);
    return results;
  }

  const co2PerGj = parseFloat(factor.co2_kg_per_gj);
  const ch4PerGj = parseFloat(factor.ch4_kg_per_gj);
  const n2oPerGj = parseFloat(factor.n2o_kg_per_gj);
  const gwpCh4 = parseFloat(factor.gwp_ch4);
  const gwpN2o = parseFloat(factor.gwp_n2o);

  const co2 = fuelEnergyInputGj * co2PerGj;
  const ch4 = fuelEnergyInputGj * ch4PerGj;
  const n2o = fuelEnergyInputGj * n2oPerGj;
  const co2e = co2 + ch4 * gwpCh4 + n2o * gwpN2o;

  const trace = {
    fuel_name: factor.fuel_name,
    is_demo_factor: factor.is_demo,
    co2_kg_per_gj: co2PerGj,
    ch4_kg_per_gj: ch4PerGj,
    n2o_kg_per_gj: n2oPerGj,
    gwp_ch4: gwpCh4,
    gwp_n2o: gwpN2o,
    scope: "Scope 1 -- stationary combustion",
  };
  push("EMISSION_CO2", "CALCULATED", co2, "kg", null, trace);
  push("EMISSION_CH4", "CALCULATED", ch4, "kg", null, trace);
  push("EMISSION_N2O", "CALCULATED", n2o, "kg", null, trace);
  push("EMISSION_CO2E", "CALCULATED", co2e, "kg CO2e", null, trace);
  return results;
}
