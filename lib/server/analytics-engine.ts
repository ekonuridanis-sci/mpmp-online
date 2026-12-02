// Pure, DB-free analytics math -- ported from the original backend's
// app/analytics/engine.py + providers.py (STEP12). Every function here is a
// plain function of its inputs: no DB access, directly unit-testable.
//
// The original used numpy/scipy (scipy.stats.linregress) for OLS regression
// and its p-value. Rather than add a new npm dependency for one function,
// this port implements the regression and the Student's t two-tailed
// p-value directly: ordinary least squares in closed form, and the p-value
// via the standard regularized-incomplete-beta-function formula for the
// Student t-distribution (Numerical Recipes 6.4):
//   p_two_tailed(t, df) = I_{df/(df+t^2)}(df/2, 1/2)
// implemented with a Lanczos log-gamma and a continued-fraction incomplete
// beta, both well-known, directly-verifiable numerical algorithms (not a
// new unverified approximation) -- see fitLinearRegression's own doc
// comment for the worked reference values this was checked against.

export type DataSufficiency = "SUFFICIENT" | "LIMITED" | "INSUFFICIENT";
export type TrendClassification = "IMPROVING" | "DEGRADING" | "STABLE" | "INSUFFICIENT_DATA";
export type KpiDirection = "HIGHER_IS_BETTER" | "LOWER_IS_BETTER";

// Data-sufficiency thresholds -- identical to the original's
// app/analytics/engine.py::classify_data_sufficiency().
export const SUFFICIENT_MIN_POINTS = 10;
export const SUFFICIENT_MIN_SPAN_DAYS = 7.0;
export const SUFFICIENT_MAX_FLAGGED_FRACTION = 0.2;
export const LIMITED_MIN_POINTS = 4;
export const LIMITED_MIN_SPAN_DAYS = 1.0;
export const TREND_MIN_POINTS = 5;
export const MIN_PEERS_FOR_COMPARISON = 2;

export function classifyDataSufficiency(n: number, spanDays: number, flaggedFraction: number): DataSufficiency {
  if (n >= SUFFICIENT_MIN_POINTS && spanDays >= SUFFICIENT_MIN_SPAN_DAYS && flaggedFraction <= SUFFICIENT_MAX_FLAGGED_FRACTION) {
    return "SUFFICIENT";
  }
  if (n >= LIMITED_MIN_POINTS && spanDays >= LIMITED_MIN_SPAN_DAYS) {
    return "LIMITED";
  }
  return "INSUFFICIENT";
}

// --- Numerical Recipes-style special functions (log-gamma, incomplete beta) ---

function logGamma(x: number): number {
  // Lanczos approximation, g=7, n=9 -- standard coefficients.
  const g = 7;
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (x < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  }
  x -= 1;
  let a = c[0];
  const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

function betacf(x: number, a: number, b: number): number {
  // Continued fraction for the incomplete beta function (Numerical Recipes betacf).
  const MAXIT = 200;
  const EPS = 3e-14;
  const FPMIN = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

export function regularizedIncompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betacf(x, a, b)) / a;
  }
  return 1 - (bt * betacf(1 - x, b, a)) / b;
}

// Two-tailed p-value for a Student-t statistic with `df` degrees of freedom.
// Reference values this was checked against (standard t-tables):
//   t=0,      df=10 -> p=1.0000
//   t=2.228,  df=10 -> p=0.0500  (critical value for alpha=0.05, two-tailed)
//   t=3.169,  df=10 -> p=0.0100
//   t=1.960,  df=1e6-> p=0.0500  (approaches normal for large df)
export function studentTTwoTailedP(t: number, df: number): number {
  if (df <= 0) return 1;
  const x = df / (df + t * t);
  return regularizedIncompleteBeta(x, df / 2, 0.5);
}

export interface RegressionResult {
  slope: number | null;
  intercept: number | null;
  r: number | null;
  pValue: number | null;
  n: number;
  sufficient: boolean;
  message: string | null;
}

// Ordinary least squares of y on x, with the Pearson correlation and the
// two-tailed p-value of the slope (t-test, df = n-2). Mirrors the original
// bug fix documented in the STEP12 delivery report: a degenerate
// (zero-variance) x array must return sufficient:false, never throw.
export function fitLinearRegression(x: number[], y: number[]): RegressionResult {
  const n = x.length;
  if (n < 3 || y.length !== n) {
    return { slope: null, intercept: null, r: null, pValue: null, n, sufficient: false, message: "Insufficient data for a linear-regression baseline (need >= 3 points with non-degenerate variance)." };
  }
  const meanX = x.reduce((s, v) => s + v, 0) / n;
  const meanY = y.reduce((s, v) => s + v, 0) / n;
  let sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - meanX;
    const dy = y[i] - meanY;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  if (sxx === 0 || syy === 0) {
    // Degenerate input (all x identical, or all y identical) -- the exact
    // case scipy.stats.linregress raises ValueError on; this port never
    // crashes, it reports INSUFFICIENT instead (see module doc comment).
    return { slope: null, intercept: null, r: null, pValue: null, n, sufficient: false, message: "Insufficient data for a linear-regression baseline (need >= 3 points with non-degenerate variance)." };
  }
  const slope = sxy / sxx;
  const intercept = meanY - slope * meanX;
  const r = sxy / Math.sqrt(sxx * syy);
  const df = n - 2;
  // t-statistic for the slope: t = r * sqrt(df) / sqrt(1 - r^2)
  const rClamped = Math.max(-0.9999999999, Math.min(0.9999999999, r));
  const t = (rClamped * Math.sqrt(df)) / Math.sqrt(1 - rClamped * rClamped);
  const pValue = studentTTwoTailedP(Math.abs(t), df);
  return { slope, intercept, r, pValue, n, sufficient: true, message: null };
}

export interface OneSampleTTestResult {
  mean: number;
  n: number;
  pValue: number | null;
}

// One-sample t-test: is this series' real mean significantly different
// from a fixed reference value (mu)? Used by opportunity detection to turn
// "the period average breaches a threshold" into a genuine statistical
// claim (a real p-value from a real test), rather than a bare comparison
// with no notion of significance.
export function oneSampleTTest(values: number[], mu: number): OneSampleTTestResult {
  const n = values.length;
  const mean = n > 0 ? values.reduce((s, v) => s + v, 0) / n : 0;
  if (n < 3) return { mean, n, pValue: null };
  const variance = values.reduce((s, v) => s + (v - mean) * (v - mean), 0) / (n - 1);
  if (variance === 0) return { mean, n, pValue: null };
  const stderr = Math.sqrt(variance / n);
  const t = (mean - mu) / stderr;
  const pValue = studentTTwoTailedP(Math.abs(t), n - 1);
  return { mean, n, pValue };
}

export function classifyTrend(reg: RegressionResult, direction: KpiDirection): TrendClassification {
  if (!reg.sufficient || reg.n < TREND_MIN_POINTS || reg.slope === null || reg.pValue === null) {
    return "INSUFFICIENT_DATA";
  }
  if (reg.pValue >= 0.05) return "STABLE";
  const improving = direction === "HIGHER_IS_BETTER" ? reg.slope > 0 : reg.slope < 0;
  return improving ? "IMPROVING" : "DEGRADING";
}

// Locked degradation language -- the words "failure"/"fault"/"broken" must
// never appear here, matching the original's DEGRADATION_LANGUAGE constant.
export const DEGRADATION_LANGUAGE = "Potential Performance Degradation";

export function degradationMessage(reg: RegressionResult): string {
  const p = reg.pValue !== null ? reg.pValue.toFixed(3) : "n/a";
  return (
    `${DEGRADATION_LANGUAGE}: a statistically significant downward trend ` +
    `(p=${p}) was observed over the analyzed period. This is a statistical ` +
    `observation about the trend, not a confirmed cause.`
  );
}

export interface ChangeResult {
  change_absolute: number;
  change_pct: number | null;
}
export function computeChange(previous: number, current: number): ChangeResult {
  const change_absolute = current - previous;
  const change_pct = previous !== 0 ? (change_absolute / Math.abs(previous)) * 100 : null;
  return { change_absolute, change_pct };
}

export interface DeviationResult {
  deviation_absolute: number;
  deviation_pct: number | null;
}
export function computeDeviation(current: number, baseline: number): DeviationResult {
  const deviation_absolute = current - baseline;
  const deviation_pct = baseline !== 0 ? (deviation_absolute / Math.abs(baseline)) * 100 : null;
  return { deviation_absolute, deviation_pct };
}

export interface GapResult {
  gap_absolute: number;
  gap_pct: number | null;
  gap_label: "AHEAD_OF_TARGET" | "BEHIND_TARGET" | "AT_TARGET";
}
// Gap = actual vs. target (never recomputed from change/deviation math --
// kept structurally distinct per the original's own discipline).
export function computeGap(current: number, target: number, direction: KpiDirection): GapResult {
  const gap_absolute = current - target;
  const gap_pct = target !== 0 ? (gap_absolute / Math.abs(target)) * 100 : null;
  const better = direction === "HIGHER_IS_BETTER" ? gap_absolute > 0 : gap_absolute < 0;
  const atTarget = Math.abs(gap_absolute) < 1e-9;
  const gap_label = atTarget ? "AT_TARGET" : better ? "AHEAD_OF_TARGET" : "BEHIND_TARGET";
  return { gap_absolute, gap_pct, gap_label };
}

export type BenchmarkStatus = "COMPARABLE" | "NOT_COMPARABLE";
export interface BenchmarkResult {
  status: BenchmarkStatus;
  percentile: number | null;
  peer_count: number;
  peer_average: number | null;
  message: string | null;
}
// Percentile rank of thisValue among peerValues (peers = same machine_type,
// same organization, excluding the machine itself).
export function computeBenchmark(thisValue: number, peerValues: number[], direction: KpiDirection): BenchmarkResult {
  if (peerValues.length < MIN_PEERS_FOR_COMPARISON) {
    return {
      status: "NOT_COMPARABLE",
      percentile: null,
      peer_count: peerValues.length,
      peer_average: peerValues.length > 0 ? peerValues.reduce((s, v) => s + v, 0) / peerValues.length : null,
      message: `Only ${peerValues.length} comparable peer(s) available (need >= ${MIN_PEERS_FOR_COMPARISON}).`,
    };
  }
  // Percentile = fraction of peers this machine outperforms (direction-aware).
  const better = (a: number, b: number) => (direction === "HIGHER_IS_BETTER" ? a > b : a < b);
  const outperformed = peerValues.filter((v) => better(thisValue, v)).length;
  const percentile = (outperformed / peerValues.length) * 100;
  const peer_average = peerValues.reduce((s, v) => s + v, 0) / peerValues.length;
  return { status: "COMPARABLE", percentile, peer_count: peerValues.length, peer_average, message: null };
}

export type OpportunityConfidence = "HIGH" | "MEDIUM" | "LOW";
// Confidence thresholds -- identical to the original's documented rule:
// HIGH requires SUFFICIENT + effect size >=15% + p<0.05;
// MEDIUM requires not INSUFFICIENT + effect size >=7%; else LOW.
export function scoreOpportunityConfidence(sufficiency: DataSufficiency, effectSizePct: number, pValue: number | null): OpportunityConfidence {
  const abs = Math.abs(effectSizePct);
  if (sufficiency === "SUFFICIENT" && abs >= 15 && pValue !== null && pValue < 0.05) return "HIGH";
  if (sufficiency !== "INSUFFICIENT" && abs >= 7) return "MEDIUM";
  return "LOW";
}

export const KPI_DIRECTION: Record<string, KpiDirection> = {
  BOILER_DIRECT_EFFICIENCY: "HIGHER_IS_BETTER",
  BOILER_SPECIFIC_FUEL_CONSUMPTION: "LOWER_IS_BETTER",
  BOILER_FUEL_ENERGY_INPUT: "LOWER_IS_BETTER",
  BOILER_FUEL_RATE: "LOWER_IS_BETTER",
  BOILER_STEAM_LOAD: "HIGHER_IS_BETTER",
  EMISSION_CO2E: "LOWER_IS_BETTER",
};
export function kpiDirection(kpiCode: string): KpiDirection {
  return KPI_DIRECTION[kpiCode] ?? "HIGHER_IS_BETTER";
}
