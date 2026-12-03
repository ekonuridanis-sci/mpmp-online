// Decision Verification & Effectiveness (batch 14, STEP17 Phase C
// equivalent). See the Phase C migration file's header comment for the
// full list of disclosed deviations.
import { db, newId, nowIso } from "./db";
import { fetchKpiSeries } from "./analytics-helpers";
import type { ImpactValue } from "./serializers";
import type { DecisionActionRow } from "./serializers";

const VERIFICATION_WINDOW_DAYS = 30;
const INCONCLUSIVE_MIN_POINTS = 3;
const NO_CHANGE_EPSILON = 0.1; // same unit as the KPI itself (e.g. percentage points for a %-unit KPI)

function toDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 86400000);
}

// Whichever of the 2 engine-backed action types this is, or one of the 6
// honestly-tracked ones, resolves to the REAL moment the real-world work
// was completed -- never fabricated, never assumed. Returns null when not
// actually complete yet (migration header deviations #3/#4).
export async function resolveActionCompletion(action: DecisionActionRow): Promise<{ completed: boolean; completedAt: string | null }> {
  // postgres.js can hand back a timestamp column as either a string or a
  // JS Date depending on the column/driver path -- always normalize to a
  // real ISO string before it's used anywhere else (as a query parameter
  // or stored value), never String(), which produces a Date's verbose
  // toString() form and is not valid timestamp input.
  const toIso = (v: string | Date) => (v instanceof Date ? v.toISOString() : new Date(v).toISOString());

  if (action.action_type === "WORK_ORDER" && action.work_order_id) {
    const rows = await db.sql<{ status: string; updated_at: string | Date }>`SELECT status, updated_at FROM work_orders WHERE id = ${action.work_order_id}`;
    const wo = rows[0];
    if (wo && wo.status === "COMPLETED") return { completed: true, completedAt: toIso(wo.updated_at) };
    return { completed: false, completedAt: null };
  }
  if (action.action_type === "MAINTENANCE_REQUEST" && action.maintenance_request_id) {
    // maintenance_requests never reaches COMPLETED directly in this
    // checkout -- its own lifecycle ends at CONVERTED. Real completion is
    // read from the downstream work_orders row the conversion created
    // (deviation #4).
    const woRows = await db.sql<{ status: string; updated_at: string | Date }>`
      SELECT status, updated_at FROM work_orders WHERE request_id = ${action.maintenance_request_id} AND status = 'COMPLETED'
      ORDER BY updated_at DESC LIMIT 1
    `;
    const wo = woRows[0];
    if (wo) return { completed: true, completedAt: toIso(wo.updated_at) };
    return { completed: false, completedAt: null };
  }
  // The 6 non-engine-backed types: decision_actions.status is the real,
  // only record of completion (manually set via the status PATCH route).
  if (action.status === "COMPLETED") return { completed: true, completedAt: toIso(action.updated_at) };
  return { completed: false, completedAt: null };
}

export interface VerificationComputation {
  kpi_code: string;
  completed_at: string;
  before_period_start: string;
  before_period_end: string;
  after_period_start: string;
  after_period_end: string;
  before_value: number | null;
  before_points: number;
  after_value: number | null;
  after_points: number;
  absolute_change: number | null;
  relative_pct_change: number | null;
  result: "IMPROVED" | "WORSENED" | "NO_CHANGE" | "INSUFFICIENT_DATA" | "INCONCLUSIVE";
  narrative: string;
}

// direction: HIGHER_IS_BETTER (e.g. efficiency) or LOWER_IS_BETTER (e.g.
// specific fuel consumption) -- decides which sign of change counts as
// IMPROVED vs WORSENED. Defaults to HIGHER_IS_BETTER, matching the
// original's own worked example (efficiency 80% -> 84%).
export async function computeVerification(
  machineId: string,
  kpiCode: string,
  completedAtIso: string,
  direction: "HIGHER_IS_BETTER" | "LOWER_IS_BETTER" = "HIGHER_IS_BETTER"
): Promise<VerificationComputation> {
  const completedAt = new Date(completedAtIso);
  const beforeEnd = toDateOnly(completedAt);
  const beforeStart = toDateOnly(addDays(completedAt, -VERIFICATION_WINDOW_DAYS));
  const afterStart = toDateOnly(completedAt);
  const afterEndDate = addDays(completedAt, VERIFICATION_WINDOW_DAYS);
  const now = new Date();
  const afterEnd = toDateOnly(afterEndDate.getTime() < now.getTime() ? afterEndDate : now);

  const beforeSeries = await fetchKpiSeries(machineId, kpiCode, beforeStart, beforeEnd);
  const afterSeries = await fetchKpiSeries(machineId, kpiCode, afterStart, afterEnd);

  const beforeValue = beforeSeries.length > 0 ? beforeSeries.reduce((s, p) => s + p.value, 0) / beforeSeries.length : null;
  const afterValue = afterSeries.length > 0 ? afterSeries.reduce((s, p) => s + p.value, 0) / afterSeries.length : null;

  let result: VerificationComputation["result"];
  let absoluteChange: number | null = null;
  let relativePctChange: number | null = null;
  let narrative: string;

  if (beforeValue === null || afterValue === null) {
    result = "INSUFFICIENT_DATA";
    narrative = `Verification is INSUFFICIENT_DATA: ${beforeValue === null ? `no calculated ${kpiCode} values exist in the 30 days before completion` : `no calculated ${kpiCode} values exist in the 30 days after completion`} (or not enough time has passed yet). This is not a finding of no change -- it means no conclusion can be drawn.`;
  } else if (beforeSeries.length < INCONCLUSIVE_MIN_POINTS || afterSeries.length < INCONCLUSIVE_MIN_POINTS) {
    result = "INCONCLUSIVE";
    absoluteChange = Number((afterValue - beforeValue).toFixed(4));
    relativePctChange = beforeValue !== 0 ? Number((((afterValue - beforeValue) / Math.abs(beforeValue)) * 100).toFixed(2)) : null;
    narrative = `Verification is INCONCLUSIVE: only ${beforeSeries.length} before / ${afterSeries.length} after calculated value(s) exist for ${kpiCode} -- too few data points (fewer than ${INCONCLUSIVE_MIN_POINTS} on one side) to trust a direction, even though a raw average change of ${absoluteChange} could be computed. This is consistent with, but does not by itself prove, any particular outcome.`;
  } else {
    absoluteChange = Number((afterValue - beforeValue).toFixed(4));
    relativePctChange = beforeValue !== 0 ? Number((((afterValue - beforeValue) / Math.abs(beforeValue)) * 100).toFixed(2)) : null;
    const signedChange = direction === "HIGHER_IS_BETTER" ? absoluteChange : -absoluteChange;
    if (Math.abs(absoluteChange) < NO_CHANGE_EPSILON) {
      result = "NO_CHANGE";
      narrative = `Verification result: NO_CHANGE. ${kpiCode} averaged ${beforeValue.toFixed(4)} before vs ${afterValue.toFixed(4)} after completion (${beforeSeries.length} vs ${afterSeries.length} calculated value(s)) -- essentially unchanged. This is an observation, not proof that the action had no effect; other factors may also have been at play.`;
    } else if (signedChange > 0) {
      result = "IMPROVED";
      narrative = `Verification result: IMPROVED. ${kpiCode} averaged ${beforeValue.toFixed(4)} before vs ${afterValue.toFixed(4)} after completion (${absoluteChange >= 0 ? "+" : ""}${absoluteChange}${relativePctChange !== null ? `, ${relativePctChange >= 0 ? "+" : ""}${relativePctChange}% relative` : ""}). This is consistent with the action having helped, but does not by itself prove causation -- other factors may also have changed over the same window.`;
    } else {
      result = "WORSENED";
      narrative = `Verification result: WORSENED. ${kpiCode} averaged ${beforeValue.toFixed(4)} before vs ${afterValue.toFixed(4)} after completion (${absoluteChange >= 0 ? "+" : ""}${absoluteChange}${relativePctChange !== null ? `, ${relativePctChange >= 0 ? "+" : ""}${relativePctChange}% relative` : ""}). This is consistent with the action not having helped (or other factors working against it), but does not by itself prove causation.`;
    }
  }

  return {
    kpi_code: kpiCode,
    completed_at: completedAtIso,
    before_period_start: beforeStart,
    before_period_end: beforeEnd,
    after_period_start: afterStart,
    after_period_end: afterEnd,
    before_value: beforeValue,
    before_points: beforeSeries.length,
    after_value: afterValue,
    after_points: afterSeries.length,
    absolute_change: absoluteChange,
    relative_pct_change: relativePctChange,
    result,
    narrative,
  };
}

const NOT_AVAILABLE: Omit<ImpactValue, "message"> = { available: false, value: null };

// energy_impact/emission_impact are ALWAYS unavailable in this checkout
// (migration header deviation #6) -- no fuel_prices/energy_prices/
// emission_factors master data exists yet for a cost/emission delta to be
// computed from (see the "Emission & GWP Factors" backlog item).
export async function computeEffectivenessImpacts(
  machineId: string,
  beforeStart: string,
  beforeEnd: string,
  afterStart: string,
  afterEnd: string
): Promise<{ production_impact: ImpactValue; maintenance_impact: ImpactValue; energy_impact: ImpactValue; emission_impact: ImpactValue }> {
  const productionBefore = await fetchKpiSeries(machineId, "BOILER_STEAM_PRODUCTION", beforeStart, beforeEnd);
  const productionAfter = await fetchKpiSeries(machineId, "BOILER_STEAM_PRODUCTION", afterStart, afterEnd);
  let production_impact: ImpactValue;
  if (productionBefore.length === 0 || productionAfter.length === 0) {
    production_impact = { available: false, value: null, message: "No calculated BOILER_STEAM_PRODUCTION values in one or both windows." };
  } else {
    const beforeAvg = productionBefore.reduce((s, p) => s + p.value, 0) / productionBefore.length;
    const afterAvg = productionAfter.reduce((s, p) => s + p.value, 0) / productionAfter.length;
    production_impact = { available: true, value: Number((afterAvg - beforeAvg).toFixed(4)), message: `Average BOILER_STEAM_PRODUCTION changed from ${beforeAvg.toFixed(2)} to ${afterAvg.toFixed(2)} t.` };
  }

  const woBefore = await db.sql<{ count: string }>`SELECT COUNT(*)::int AS count FROM work_orders WHERE machine_id = ${machineId} AND created_at >= ${beforeStart} AND created_at < ${beforeEnd}`;
  const woAfter = await db.sql<{ count: string }>`SELECT COUNT(*)::int AS count FROM work_orders WHERE machine_id = ${machineId} AND created_at >= ${afterStart} AND created_at < ${afterEnd}`;
  const mrBefore = await db.sql<{ count: string }>`SELECT COUNT(*)::int AS count FROM maintenance_requests WHERE machine_id = ${machineId} AND created_at >= ${beforeStart} AND created_at < ${beforeEnd}`;
  const mrAfter = await db.sql<{ count: string }>`SELECT COUNT(*)::int AS count FROM maintenance_requests WHERE machine_id = ${machineId} AND created_at >= ${afterStart} AND created_at < ${afterEnd}`;
  const beforeCount = Number(woBefore[0].count) + Number(mrBefore[0].count);
  const afterCount = Number(woAfter[0].count) + Number(mrAfter[0].count);
  const maintenance_impact: ImpactValue = {
    available: true,
    value: afterCount - beforeCount,
    message: `Work orders + maintenance requests opened on this machine: ${beforeCount} before vs ${afterCount} after (real counts, not estimated).`,
  };

  // energy_impact/emission_impact (batch 14, migration
  // 20261203180000_add_fuel_energy_pricing_emission_admin.sql deviation
  // #7): now real, using the same before/after-average pattern as
  // production_impact above. emission_impact reads the EMISSION_CO2E KPI
  // (genuinely computed by the pre-existing emission_v1.ts engine once an
  // emission factor is configured for the fuel type used -- exactly the
  // administration gap that migration closes). energy_impact reads
  // BOILER_FUEL_ENERGY_INPUT (GJ) -- an energy QUANTITY delta, not yet a
  // currency COST delta, since a true cost delta requires resolving which
  // fuel type was used in each historical batch and matching it to the
  // fuel_prices row effective on that batch's date, which is additional
  // complexity deliberately deferred (see that migration's header).
  const energyBefore = await fetchKpiSeries(machineId, "BOILER_FUEL_ENERGY_INPUT", beforeStart, beforeEnd);
  const energyAfter = await fetchKpiSeries(machineId, "BOILER_FUEL_ENERGY_INPUT", afterStart, afterEnd);
  let energy_impact: ImpactValue;
  if (energyBefore.length === 0 || energyAfter.length === 0) {
    energy_impact = { ...NOT_AVAILABLE, message: "No calculated BOILER_FUEL_ENERGY_INPUT values in one or both windows. This is an energy-quantity (GJ) comparison, not a currency cost -- see the fuel/energy pricing master data for cost reporting." };
  } else {
    const beforeAvg = energyBefore.reduce((s, p) => s + p.value, 0) / energyBefore.length;
    const afterAvg = energyAfter.reduce((s, p) => s + p.value, 0) / energyAfter.length;
    energy_impact = {
      available: true,
      value: Number((afterAvg - beforeAvg).toFixed(4)),
      message: `Average BOILER_FUEL_ENERGY_INPUT changed from ${beforeAvg.toFixed(2)} to ${afterAvg.toFixed(2)} GJ. This is an energy quantity, not a currency cost.`,
    };
  }

  const emissionBefore = await fetchKpiSeries(machineId, "EMISSION_CO2E", beforeStart, beforeEnd);
  const emissionAfter = await fetchKpiSeries(machineId, "EMISSION_CO2E", afterStart, afterEnd);
  let emission_impact: ImpactValue;
  if (emissionBefore.length === 0 || emissionAfter.length === 0) {
    emission_impact = { ...NOT_AVAILABLE, message: "No calculated EMISSION_CO2E values in one or both windows -- either no emission factor is configured for the fuel type used, or the batch did not record a Fuel Type input." };
  } else {
    const beforeAvg = emissionBefore.reduce((s, p) => s + p.value, 0) / emissionBefore.length;
    const afterAvg = emissionAfter.reduce((s, p) => s + p.value, 0) / emissionAfter.length;
    emission_impact = {
      available: true,
      value: Number((afterAvg - beforeAvg).toFixed(4)),
      message: `Average EMISSION_CO2E changed from ${beforeAvg.toFixed(2)} to ${afterAvg.toFixed(2)} kg CO2e.`,
    };
  }

  return { production_impact, maintenance_impact, energy_impact, emission_impact };
}

export async function insertKnowledgeIfConclusive(params: {
  organizationId: string;
  caseId: string;
  verificationId: string;
  machineId: string;
  caseTitle: string;
  issueSummary: string | null;
  actionSummary: string;
  verification: VerificationComputation;
}): Promise<string | null> {
  if (params.verification.result !== "IMPROVED" && params.verification.result !== "WORSENED" && params.verification.result !== "NO_CHANGE") {
    return null; // not conclusive -- no knowledge entry (migration header #7)
  }
  const id = newId();
  const now = nowIso();
  await db.sql`
    UPDATE decision_knowledge SET is_latest = false WHERE case_id = ${params.caseId} AND is_latest = true
  `;
  await db.sql`
    INSERT INTO decision_knowledge (id, organization_id, case_id, verification_id, machine_id, title, issue_summary, action_taken_summary, outcome_summary, result, is_latest, created_at, updated_at)
    VALUES (${id}, ${params.organizationId}, ${params.caseId}, ${params.verificationId}, ${params.machineId}, ${params.caseTitle}, ${params.issueSummary}, ${params.actionSummary}, ${params.verification.narrative}, ${params.verification.result}, true, ${now}, ${now})
  `;
  return id;
}
