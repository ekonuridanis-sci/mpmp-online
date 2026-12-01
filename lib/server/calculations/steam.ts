// IAPWS-IF97 steam property wrapper, ported from the Python backend's
// app/calculations/thermodynamics/steam.py (which used the `iapws` PyPI
// package). This uses the `iapws-if97` npm package, which implements the
// same IAPWS-IF97 industrial formulation. Verified against the same
// reference figures used for the Python version (P = 1101.325 kPa):
//   T_sat = 184.123 degC, h_f = 781.43 kJ/kg, h_g = 2780.71 kJ/kg
// and feedwater at T = 80 degC -> h = 334.95 kJ/kg (saturated-liquid-at-T
// approximation, matching the Python implementation's behavior exactly).
import { solvePx, solvePT, solveTx } from "iapws-if97";

export class ContradictorySteamDataError extends Error {}

export const SteamPropertyService = {
  libraryInfo() {
    return { library: "iapws-if97", formulation: "IF97" };
  },

  saturationTemperatureC(pKpa: number): number {
    const pMpa = pKpa / 1000;
    const state = solvePx(pMpa, 0.5);
    return state.temperature - 273.15;
  },

  saturatedLiquidEnthalpy(pKpa: number): number {
    const pMpa = pKpa / 1000;
    return solvePx(pMpa, 0).enthalpy; // kJ/kg
  },

  saturatedVapourEnthalpy(pKpa: number): number {
    const pMpa = pKpa / 1000;
    return solvePx(pMpa, 1).enthalpy;
  },

  /** Saturated-liquid enthalpy at the given temperature (feedwater). Returns [enthalpy_kJ_per_kg, basis]. */
  waterEnthalpy(tempC: number): [number, string] {
    const tK = tempC + 273.15;
    const state = solveTx(tK, 0);
    return [state.enthalpy, "saturated_liquid_at_temperature"];
  },

  /** Returns [enthalpy_kJ_per_kg, basis, trace]. */
  steamEnthalpy(
    pKpa: number,
    tempC: number | null,
    dryness: number | null
  ): [number, string, Record<string, unknown>] {
    const pMpa = pKpa / 1000;
    const tSatC = SteamPropertyService.saturationTemperatureC(pKpa);
    if (tempC !== null && tempC > tSatC + 0.5) {
      const state = solvePT(pMpa, tempC + 273.15);
      return [state.enthalpy, "superheated", { t_sat_c: tSatC, basis: "P,T superheated" }];
    }
    if (tempC !== null && tempC < tSatC - 0.5) {
      throw new ContradictorySteamDataError(
        `Recorded steam temperature (${tempC} C) is below the saturation ` +
          `temperature (${tSatC.toFixed(3)} C) at the recorded pressure -- contradictory data.`
      );
    }
    const x = dryness !== null && dryness !== undefined ? dryness : 1.0;
    const hF = SteamPropertyService.saturatedLiquidEnthalpy(pKpa);
    const hG = SteamPropertyService.saturatedVapourEnthalpy(pKpa);
    const h = hF + x * (hG - hF);
    return [h, "saturated", { t_sat_c: tSatC, h_f: hF, h_g: hG, dryness_used: x }];
  },
};
