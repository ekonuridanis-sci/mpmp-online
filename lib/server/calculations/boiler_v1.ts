// Ported from the Python backend's app/calculations/boiler_v1.py --
// 9 KPIs, direct method, per the Boiler Calculation Reference doc.
import { SteamPropertyService, ContradictorySteamDataError } from "./steam";

export type KpiStatus = "CALCULATED" | "INSUFFICIENT_DATA" | "INVALID_INPUT" | "NOT_APPLICABLE";

export interface KpiResult {
  kpi_code: string;
  engine_key: string;
  version: string;
  status: KpiStatus;
  value: number | null;
  unit: string | null;
  message: string | null;
  trace: Record<string, unknown>;
}

type Inputs = Record<string, number | null | undefined>;

function get(inputs: Inputs, code: string): number | null {
  const v = inputs[code];
  return v === undefined || v === null ? null : v;
}

export function runAll(inputs: Inputs, ratedCapacity: number | null): KpiResult[] {
  const results: KpiResult[] = [];

  function push(
    code: string,
    engineKey: string,
    status: KpiStatus,
    value: number | null = null,
    unit: string | null = null,
    message: string | null = null,
    trace: Record<string, unknown> | null = null
  ) {
    results.push({
      kpi_code: code,
      engine_key: engineKey,
      version: "1.0.0",
      status,
      value,
      unit,
      message,
      trace: trace || {},
    });
  }

  const fuel = get(inputs, "fuel_consumption");
  const hours = get(inputs, "operating_hours");
  const steam = get(inputs, "steam_production");
  const hv = get(inputs, "fuel_heating_value");
  const pressureG = get(inputs, "steam_pressure");
  const fwTemp = get(inputs, "feedwater_temperature");
  const steamTemp = get(inputs, "steam_temperature");
  const dryness = get(inputs, "steam_dryness_fraction");

  // KPI 1: fuel consumption
  if (fuel === null) {
    push("BOILER_FUEL_CONSUMPTION", "boiler.fuel_consumption", "INSUFFICIENT_DATA", null, null, "Missing fuel_consumption");
  } else {
    push("BOILER_FUEL_CONSUMPTION", "boiler.fuel_consumption", "CALCULATED", fuel, "kg");
  }

  // KPI 2: fuel rate
  if (fuel === null || hours === null) {
    push("BOILER_FUEL_RATE", "boiler.fuel_rate", "INSUFFICIENT_DATA", null, null, "Missing fuel_consumption or operating_hours");
  } else if (hours === 0) {
    push("BOILER_FUEL_RATE", "boiler.fuel_rate", "NOT_APPLICABLE", null, null, "Operating hours is zero");
  } else {
    push("BOILER_FUEL_RATE", "boiler.fuel_rate", "CALCULATED", fuel / hours, "kg/h");
  }

  // KPI 3: steam production
  if (steam === null) {
    push("BOILER_STEAM_PRODUCTION", "boiler.steam_production", "INSUFFICIENT_DATA", null, null, "Missing steam_production");
  } else {
    push("BOILER_STEAM_PRODUCTION", "boiler.steam_production", "CALCULATED", steam, "t");
  }

  // KPI 4: steam rate
  if (steam === null || hours === null) {
    push("BOILER_STEAM_RATE", "boiler.steam_rate", "INSUFFICIENT_DATA", null, null, "Missing steam_production or operating_hours");
  } else if (hours === 0) {
    push("BOILER_STEAM_RATE", "boiler.steam_rate", "NOT_APPLICABLE", null, null, "Operating hours is zero");
  } else {
    push("BOILER_STEAM_RATE", "boiler.steam_rate", "CALCULATED", steam / hours, "t/h");
  }

  // KPI 5: specific fuel consumption
  if (fuel === null || steam === null) {
    push(
      "BOILER_SPECIFIC_FUEL_CONSUMPTION",
      "boiler.specific_fuel_consumption",
      "INSUFFICIENT_DATA",
      null,
      null,
      "Missing fuel_consumption or steam_production"
    );
  } else if (steam === 0) {
    push("BOILER_SPECIFIC_FUEL_CONSUMPTION", "boiler.specific_fuel_consumption", "INSUFFICIENT_DATA", null, null, "Steam production is zero");
  } else {
    push("BOILER_SPECIFIC_FUEL_CONSUMPTION", "boiler.specific_fuel_consumption", "CALCULATED", fuel / steam, "kg/t");
  }

  // KPI 6: fuel energy input
  let qIn: number | null = null;
  if (fuel === null || hv === null) {
    push("BOILER_FUEL_ENERGY_INPUT", "boiler.fuel_energy_input", "INSUFFICIENT_DATA", null, null, "Missing fuel_consumption or fuel_heating_value");
  } else {
    qIn = fuel * hv; // MJ
    push("BOILER_FUEL_ENERGY_INPUT", "boiler.fuel_energy_input", "CALCULATED", qIn / 1000.0, "GJ");
  }

  // KPI 7: useful energy output
  let qOutMj: number | null = null;
  const assumptions: Record<string, unknown>[] = [];
  if (steam === null || pressureG === null || fwTemp === null) {
    push(
      "BOILER_STEAM_ENERGY_OUTPUT",
      "boiler.steam_energy_output",
      "INSUFFICIENT_DATA",
      null,
      null,
      "Missing steam_production, steam_pressure, or feedwater_temperature"
    );
  } else {
    try {
      const pKpa = pressureG * 100 + 101.325;
      let drynessUsed: number | null;
      if (dryness === null && steamTemp === null) {
        drynessUsed = 1.0;
        assumptions.push({
          parameter: "steam_dryness_fraction",
          value: 1.0,
          reason: "boiler.default_steam_dryness_fraction setting (dry saturated steam, physical upper bound)",
          impact: "If the steam is actually wet, reported efficiency is too high.",
        });
      } else {
        drynessUsed = dryness;
      }
      const [hSteam, basis, sTrace] = SteamPropertyService.steamEnthalpy(pKpa, steamTemp, drynessUsed);
      const [hFw, fwBasis] = SteamPropertyService.waterEnthalpy(fwTemp);
      const qOut = steam * 1000.0 * (hSteam - hFw); // kg * kJ/kg = kJ
      qOutMj = qOut / 1000.0;
      const trace = {
        p_kpa: pKpa,
        h_steam: hSteam,
        h_feedwater: hFw,
        basis,
        feedwater_basis: fwBasis,
        ...sTrace,
        assumptions,
      };
      push("BOILER_STEAM_ENERGY_OUTPUT", "boiler.steam_energy_output", "CALCULATED", qOutMj / 1000.0, "GJ", null, trace);
    } catch (e) {
      if (e instanceof ContradictorySteamDataError) {
        push("BOILER_STEAM_ENERGY_OUTPUT", "boiler.steam_energy_output", "INVALID_INPUT", null, null, e.message);
        qOutMj = null;
      } else {
        throw e;
      }
    }
  }

  // KPI 8: steam load
  if (steam === null || hours === null) {
    push("BOILER_STEAM_LOAD", "boiler.steam_load", "INSUFFICIENT_DATA", null, null, "Missing steam_production or operating_hours");
  } else if (hours === 0) {
    push("BOILER_STEAM_LOAD", "boiler.steam_load", "NOT_APPLICABLE", null, null, "Operating hours is zero");
  } else if (!ratedCapacity) {
    push("BOILER_STEAM_LOAD", "boiler.steam_load", "INSUFFICIENT_DATA", null, null, "Missing machine.capacity");
  } else {
    const load = (steam / hours / ratedCapacity) * 100;
    push("BOILER_STEAM_LOAD", "boiler.steam_load", "CALCULATED", load, "%");
  }

  // KPI 9: direct efficiency
  if (qIn === null || qOutMj === null) {
    push(
      "BOILER_DIRECT_EFFICIENCY",
      "boiler.direct_efficiency",
      "INSUFFICIENT_DATA",
      null,
      null,
      "Missing inputs for fuel energy input or useful energy output"
    );
  } else if (qIn === 0) {
    push("BOILER_DIRECT_EFFICIENCY", "boiler.direct_efficiency", "INSUFFICIENT_DATA", null, null, "Fuel energy input is zero");
  } else {
    const eff = (qOutMj / qIn) * 100;
    if (eff > 120) {
      push(
        "BOILER_DIRECT_EFFICIENCY",
        "boiler.direct_efficiency",
        "INVALID_INPUT",
        null,
        null,
        `Calculated efficiency ${eff.toFixed(2)}% exceeds 120% -- internally inconsistent data ` +
          `(over-reading steam meter, under-reading fuel meter, or wrong heating value).`
      );
    } else {
      push(
        "BOILER_DIRECT_EFFICIENCY",
        "boiler.direct_efficiency",
        "CALCULATED",
        eff,
        "%",
        eff > 100 ? "Efficiency above 100%" : null,
        { q_out_mj: qOutMj, q_in_mj: qIn, assumptions }
      );
    }
  }

  return results;
}
