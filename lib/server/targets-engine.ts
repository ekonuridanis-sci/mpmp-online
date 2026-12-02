// Targets & KPI Performance Status (batch 9) -- pure, DB-free math. See
// the migration file's header comment for the full list of disclosed
// deviations from claude/MPMP_Dashboard_Reference.md (sections 5-7).

export type KpiDirection = "HIGHER_IS_BETTER" | "LOWER_IS_BETTER";

export type KpiStatus = "EXCELLENT" | "GOOD" | "NORMAL" | "WARNING" | "CRITICAL" | "NO_TARGET" | "NO_DATA";

export interface DeviationBands {
  excellentDeviation: number;
  warningDeviation: number;
  criticalDeviation: number;
}

// Status is decided from the target's OWN configured deviation bands, not
// from a threshold in this code -- per the reference doc. The bands are
// applied as absolute-unit thresholds against (actual - target), with
// `direction` deciding which side of zero is "better". See migration
// header deviation #5 for why this reads the bands as raw deltas rather
// than a percentage of the target.
export function computeKpiStatus(
  actual: number | null,
  target: number | null,
  direction: KpiDirection,
  bands: DeviationBands | null
): KpiStatus {
  if (target === null || bands === null) return "NO_TARGET";
  if (actual === null) return "NO_DATA";

  // "goodness" = how far actual is on the GOOD side of target, in the
  // target's own unit. Positive = better than target, negative = worse.
  const goodness = direction === "HIGHER_IS_BETTER" ? actual - target : target - actual;

  if (goodness >= bands.excellentDeviation) return "EXCELLENT";
  if (goodness >= 0) return "GOOD";
  if (goodness >= -bands.warningDeviation) return "NORMAL";
  if (goodness >= -bands.criticalDeviation) return "WARNING";
  return "CRITICAL";
}

export interface VarianceResult {
  variance_absolute: number;
  variance_relative_pct: number | null;
  variance_is_percentage_point: boolean;
  variance_label: string;
}

// variance_absolute is ALWAYS (actual - target), never flipped by
// direction -- see migration header deviation #6. variance_is_percentage_point
// is true exactly when the KPI's own unit is "%", per the reference doc's
// "an efficiency of 83.63% against 86% target is 2.37 PERCENTAGE POINTS,
// not 2.37%" distinction.
export function computeVariance(actual: number, target: number, unitLabel: string | null): VarianceResult {
  const absolute = actual - target;
  const isPp = unitLabel === "%";
  // variance_relative_pct is always computed when the target is non-zero --
  // the reference doc's own worked example populates it even when
  // variance_is_percentage_point is true, as a secondary figure. Only
  // variance_label (the human-facing string) picks one framing: "percentage
  // points" for a % KPI (never conflating pp with %, per the reference
  // doc), or the absolute-plus-relative form otherwise.
  const relative = target !== 0 ? (absolute / Math.abs(target)) * 100 : null;
  const label = isPp
    ? `${absolute >= 0 ? "+" : ""}${absolute.toFixed(2)} percentage points`
    : relative !== null
      ? `${absolute >= 0 ? "+" : ""}${absolute.toFixed(2)} ${unitLabel ?? ""} (${relative >= 0 ? "+" : ""}${relative.toFixed(2)}%)`.trim()
      : `${absolute >= 0 ? "+" : ""}${absolute.toFixed(2)} ${unitLabel ?? ""}`.trim();
  return {
    variance_absolute: absolute,
    variance_relative_pct: relative,
    variance_is_percentage_point: isPp,
    variance_label: label,
  };
}
