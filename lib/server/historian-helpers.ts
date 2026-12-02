import { ApiError } from "./http";
import { db, newId, nowIso } from "./db";
import type { HistorianMeasurementRow, DataQualityRuleRow } from "./serializers";

export const DATA_QUALITY_CHECK_TYPES = ["RANGE_CHECK", "MISSING_VALUE", "STALE_DATA", "DUPLICATE_VALUE", "RATE_OF_CHANGE"] as const;
export const HISTORIAN_SOURCE_TYPES = ["MEASUREMENT", "MANUAL"] as const;
export const AGGREGATE_BUCKET_SIZES = ["HOUR", "DAY"] as const;
export const AGGREGATE_METHODS = ["AVG", "MIN", "MAX", "SUM", "LAST"] as const;

export async function getHistorianMeasurementOr404(id: string): Promise<HistorianMeasurementRow> {
  const rows = await db.sql<HistorianMeasurementRow>`SELECT * FROM historian_measurements WHERE id = ${id}`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Historian measurement not found");
  return row;
}

export function assertHistorianMeasurementInScope(orgId: string | null, row: HistorianMeasurementRow) {
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Historian measurement not found");
}

export async function getDataQualityRuleOr404(id: string): Promise<DataQualityRuleRow> {
  const rows = await db.sql<DataQualityRuleRow>`SELECT * FROM data_quality_rules WHERE id = ${id}`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Data quality rule not found");
  return row;
}

// Pulls every `measurements` row not yet ingested into the historian
// (the uq_historian_source_measurement index makes this safe to call
// repeatedly -- an already-synced row is simply skipped) and inserts it
// as a new, UNDER_REVIEW historian_measurements row. Scope: a specific
// machine_id when given, else every machine in orgId's scope (or every
// machine at all for SUPER_ADMIN/orgId=null).
export async function syncMeasurementsIntoHistorian(orgId: string | null, machineId: string | null): Promise<number> {
  const now = nowIso();
  type SourceRow = {
    id: string;
    machine_id: string;
    organization_id: string;
    parameter_definition_id: string;
    period_date: string;
    value_raw: string | null;
    value_normalized: string | null;
    unit_raw_id: string | null;
    unit_normalized_id: string | null;
  };
  const conditions = ["hm.id IS NULL"];
  const params: string[] = [];
  if (machineId) { params.push(machineId); conditions.push(`mb.machine_id = $${params.length}`); }
  if (orgId) { params.push(orgId); conditions.push(`mach.organization_id = $${params.length}`); }
  const rows = (await db.sql.unsafe(`
    SELECT m.id, mb.machine_id, mach.organization_id, m.parameter_definition_id, mb.period_date,
           m.value_raw, m.value_normalized, m.unit_raw_id, m.unit_normalized_id
    FROM measurements m
    JOIN measurement_batches mb ON mb.id = m.batch_id
    JOIN machines mach ON mach.id = mb.machine_id
    LEFT JOIN historian_measurements hm ON hm.source_measurement_id = m.id
    WHERE ${conditions.join(" AND ")}
  `, params)) as unknown as SourceRow[];

  for (const r of rows) {
    const rawValue = r.value_normalized ?? r.value_raw;
    const rawUnitId = r.unit_normalized_id ?? r.unit_raw_id;
    await db.sql`
      INSERT INTO historian_measurements (
        id, organization_id, machine_id, parameter_definition_id, data_tag_id,
        source_type, source_measurement_id, recorded_at, raw_value, raw_unit_id,
        quality_status, validation_checks, is_demo, created_at, updated_at
      ) VALUES (
        ${newId()}, ${r.organization_id}, ${r.machine_id}, ${r.parameter_definition_id}, NULL,
        'MEASUREMENT', ${r.id}, ${r.period_date}::timestamptz, ${rawValue}, ${rawUnitId},
        'UNDER_REVIEW', '[]'::jsonb, false, ${now}, ${now}
      )
      ON CONFLICT (source_measurement_id) WHERE source_measurement_id IS NOT NULL DO NOTHING
    `;
  }
  return rows.length;
}

interface ParamBounds {
  soft_min: string | number | null;
  soft_max: string | number | null;
  hard_min: string | number | null;
  hard_max: string | number | null;
}

// Runs every active data_quality_rule applicable to a historian_measurements
// row (global rules, plus rules scoped to the machine's machine_type and/or
// the row's own parameter) and writes the worst-wins quality_status plus the
// full list of check results to validation_checks. Never touches raw_value
// -- "raw" and "validated" are the same row, two different moments, exactly
// matching the original's own documented discipline.
const STATUS_RANK: Record<string, number> = { VALID: 0, VALID_WITH_WARNING: 1, INVALID: 2 };

export async function runQualityChecks(orgId: string | null, machineId: string | null, parameterDefinitionId: string | null, limit: number): Promise<{ checked: number; valid: number; warning: number; invalid: number }> {
  type Row = HistorianMeasurementRow & { machine_type_id: string };
  const conditions: string[] = [];
  const params: string[] = [];
  if (orgId) { params.push(orgId); conditions.push(`hm.organization_id = $${params.length}`); }
  if (machineId) { params.push(machineId); conditions.push(`hm.machine_id = $${params.length}`); }
  if (parameterDefinitionId) { params.push(parameterDefinitionId); conditions.push(`hm.parameter_definition_id = $${params.length}`); }
  params.push(String(limit));
  const rows = (await db.sql.unsafe(`
    SELECT hm.*, mach.machine_type_id
    FROM historian_measurements hm
    JOIN machines mach ON mach.id = hm.machine_id
    ${conditions.length > 0 ? "WHERE " + conditions.join(" AND ") : ""}
    ORDER BY hm.recorded_at DESC
    LIMIT $${params.length}
  `, params)) as unknown as Row[];

  let valid = 0, warning = 0, invalid = 0;

  for (const row of rows) {
    const rules = await db.sql<DataQualityRuleRow>`
      SELECT * FROM data_quality_rules
      WHERE is_active = true
        AND (organization_id IS NULL OR organization_id = ${row.organization_id})
        AND (machine_type_id IS NULL OR machine_type_id = ${row.machine_type_id})
        AND (parameter_definition_id IS NULL OR parameter_definition_id = ${row.parameter_definition_id})
    `;

    const checks: { check_type: string; status: string; detail: string }[] = [];
    let worst = "VALID";
    const markWorst = (s: string) => { if (STATUS_RANK[s] > STATUS_RANK[worst]) worst = s; };

    for (const rule of rules) {
      if (rule.check_type === "MISSING_VALUE") {
        const ok = row.raw_value !== null && row.raw_value !== undefined;
        checks.push({ check_type: rule.check_type, status: ok ? "VALID" : "INVALID", detail: ok ? "Value present." : "Value is missing." });
        if (!ok) markWorst("INVALID");
      } else if (rule.check_type === "RANGE_CHECK") {
        if (row.raw_value === null) continue; // MISSING_VALUE's job, not this one's
        const boundsRows = await db.sql<ParamBounds>`SELECT soft_min, soft_max, hard_min, hard_max FROM parameter_definitions WHERE id = ${row.parameter_definition_id}`;
        const b = boundsRows[0];
        const v = Number(row.raw_value);
        const hardMin = b?.hard_min === null || b?.hard_min === undefined ? null : Number(b.hard_min);
        const hardMax = b?.hard_max === null || b?.hard_max === undefined ? null : Number(b.hard_max);
        const softMin = b?.soft_min === null || b?.soft_min === undefined ? null : Number(b.soft_min);
        const softMax = b?.soft_max === null || b?.soft_max === undefined ? null : Number(b.soft_max);
        if ((hardMin !== null && v < hardMin) || (hardMax !== null && v > hardMax)) {
          checks.push({ check_type: rule.check_type, status: "INVALID", detail: `Value ${v} outside hard range [${hardMin ?? "-inf"}, ${hardMax ?? "+inf"}].` });
          markWorst("INVALID");
        } else if ((softMin !== null && v < softMin) || (softMax !== null && v > softMax)) {
          checks.push({ check_type: rule.check_type, status: "VALID_WITH_WARNING", detail: `Value ${v} outside soft range [${softMin ?? "-inf"}, ${softMax ?? "+inf"}].` });
          markWorst("VALID_WITH_WARNING");
        } else {
          checks.push({ check_type: rule.check_type, status: "VALID", detail: "Within configured range." });
        }
      } else if (rule.check_type === "STALE_DATA") {
        const maxAgeHours = rule.threshold_value === null ? 24 : Number(rule.threshold_value);
        const ageHours = (Date.now() - new Date(row.recorded_at).getTime()) / 3600000;
        const stale = ageHours > maxAgeHours;
        checks.push({ check_type: rule.check_type, status: stale ? "VALID_WITH_WARNING" : "VALID", detail: stale ? `Reading is ${ageHours.toFixed(1)}h old (limit ${maxAgeHours}h).` : "Within freshness window." });
        if (stale) markWorst("VALID_WITH_WARNING");
      } else if (rule.check_type === "DUPLICATE_VALUE") {
        const dupRows = await db.sql<{ id: string }>`
          SELECT id FROM historian_measurements
          WHERE machine_id = ${row.machine_id} AND parameter_definition_id = ${row.parameter_definition_id}
            AND recorded_at = ${row.recorded_at} AND id != ${row.id}
          LIMIT 1
        `;
        const dup = dupRows.length > 0;
        checks.push({ check_type: rule.check_type, status: dup ? "VALID_WITH_WARNING" : "VALID", detail: dup ? "Another reading exists for this machine/parameter/timestamp." : "No duplicate found." });
        if (dup) markWorst("VALID_WITH_WARNING");
      } else if (rule.check_type === "RATE_OF_CHANGE") {
        if (row.raw_value === null) continue;
        const prevRows = await db.sql<{ raw_value: string | null; recorded_at: string | Date }>`
          SELECT raw_value, recorded_at FROM historian_measurements
          WHERE machine_id = ${row.machine_id} AND parameter_definition_id = ${row.parameter_definition_id}
            AND recorded_at < ${row.recorded_at} AND raw_value IS NOT NULL
          ORDER BY recorded_at DESC LIMIT 1
        `;
        const prev = prevRows[0];
        if (prev) {
          const hours = Math.max((new Date(row.recorded_at).getTime() - new Date(prev.recorded_at).getTime()) / 3600000, 0.01);
          const rate = Math.abs(Number(row.raw_value) - Number(prev.raw_value)) / hours;
          const maxRate = rule.threshold_value === null ? Infinity : Number(rule.threshold_value);
          const exceeded = rate > maxRate;
          checks.push({ check_type: rule.check_type, status: exceeded ? "VALID_WITH_WARNING" : "VALID", detail: exceeded ? `Rate of change ${rate.toFixed(3)}/h exceeds limit ${maxRate}/h.` : "Rate of change within limit." });
          if (exceeded) markWorst("VALID_WITH_WARNING");
        }
      }
    }

    const finalStatus = checks.length === 0 ? "VALID" : worst;
    if (finalStatus === "VALID") valid++; else if (finalStatus === "INVALID") invalid++; else warning++;

    await db.sql`
      UPDATE historian_measurements
      SET quality_status = ${finalStatus}, validation_checks = ${JSON.stringify(checks)}::jsonb, checked_at = ${nowIso()}, updated_at = ${nowIso()}
      WHERE id = ${row.id}
    `;
  }

  return { checked: rows.length, valid, warning, invalid };
}

interface DimensionScore {
  score: number | null;
  weight: number;
  sample_count: number;
  message: string;
}

// 4 independently-computable dimensions (completeness, validity,
// timeliness, consistency) -- see the migration header for why not the
// original's stated 7. A dimension's score is null, never 0, when there
// is nothing to measure; overall_score renormalizes weights across only
// the scorable dimensions, and is itself null when none are scorable.
export async function computeDataQualityScore(machineId: string, periodStart: string, periodEnd: string): Promise<{ overallScore: number | null; dimensionScores: Record<string, DimensionScore>; status: string }> {
  const rows = await db.sql<{ raw_value: string | null; quality_status: string; validation_checks: unknown }>`
    SELECT raw_value, quality_status, validation_checks FROM historian_measurements
    WHERE machine_id = ${machineId} AND recorded_at >= ${periodStart} AND recorded_at < ${periodEnd}
  `;

  const total = rows.length;
  const dims: Record<string, DimensionScore> = {
    completeness: { score: null, weight: 0.25, sample_count: total, message: "No readings in this period." },
    validity: { score: null, weight: 0.25, sample_count: 0, message: "No checked readings in this period." },
    timeliness: { score: null, weight: 0.25, sample_count: total, message: "No readings in this period." },
    consistency: { score: null, weight: 0.25, sample_count: total, message: "No readings in this period." },
  };

  if (total > 0) {
    const withValue = rows.filter((r) => r.raw_value !== null).length;
    dims.completeness = { score: Number(((withValue / total) * 100).toFixed(2)), weight: 0.25, sample_count: total, message: `${withValue}/${total} readings have a non-null value.` };

    const checked = rows.filter((r) => r.quality_status !== "UNDER_REVIEW");
    if (checked.length > 0) {
      const ok = checked.filter((r) => r.quality_status === "VALID" || r.quality_status === "VALID_WITH_WARNING" || r.quality_status === "ESTIMATED").length;
      dims.validity = { score: Number(((ok / checked.length) * 100).toFixed(2)), weight: 0.25, sample_count: checked.length, message: `${ok}/${checked.length} checked readings are valid.` };
    }

    const hasFlag = (checksJson: unknown, type: string) => Array.isArray(checksJson) && checksJson.some((c) => c && typeof c === "object" && (c as { check_type?: string; status?: string }).check_type === type && (c as { status?: string }).status !== "VALID");
    const staleCount = rows.filter((r) => hasFlag(r.validation_checks, "STALE_DATA")).length;
    dims.timeliness = { score: Number((((total - staleCount) / total) * 100).toFixed(2)), weight: 0.25, sample_count: total, message: `${total - staleCount}/${total} readings within freshness window.` };

    const dupCount = rows.filter((r) => hasFlag(r.validation_checks, "DUPLICATE_VALUE")).length;
    dims.consistency = { score: Number((((total - dupCount) / total) * 100).toFixed(2)), weight: 0.25, sample_count: total, message: `${total - dupCount}/${total} readings have no detected duplicate.` };
  }

  const scorable = Object.values(dims).filter((d) => d.score !== null);
  let overallScore: number | null = null;
  if (scorable.length > 0) {
    const weightSum = scorable.reduce((s, d) => s + d.weight, 0);
    overallScore = Number((scorable.reduce((s, d) => s + (d.score as number) * d.weight, 0) / weightSum).toFixed(2));
  }

  return { overallScore, dimensionScores: dims, status: overallScore === null ? "INSUFFICIENT_DATA" : "SCORED" };
}

// Upsert aggregation -- a deliberately different discipline from
// historian_measurements' own never-mutate-in-place rule (see migration
// header #7). SUM is only permitted for a parameter explicitly flagged
// is_cumulative (#8) -- raises before any computation, matching the
// original's own non-summable-parameter guard.
export async function computeHistorianAggregates(
  machineId: string,
  parameterDefinitionId: string,
  bucketSize: "HOUR" | "DAY",
  method: "AVG" | "MIN" | "MAX" | "SUM" | "LAST",
  from: string,
  to: string
): Promise<number> {
  if (method === "SUM") {
    const paramRows = await db.sql<{ is_cumulative: boolean }>`SELECT is_cumulative FROM parameter_definitions WHERE id = ${parameterDefinitionId}`;
    if (!paramRows[0]?.is_cumulative) {
      throw new ApiError(400, "NON_SUMMABLE_PARAMETER", "This parameter is not flagged cumulative -- SUM would produce a meaningless total (e.g. summing a temperature or pressure reading).");
    }
  }

  const truncUnit = bucketSize === "HOUR" ? "hour" : "day";
  const aggExpr = method === "AVG" ? "AVG(raw_value)" : method === "MIN" ? "MIN(raw_value)" : method === "MAX" ? "MAX(raw_value)" : method === "SUM" ? "SUM(raw_value)" : null;

  let buckets: { bucket_start: string | Date; value: string | number | null; sample_count: number }[];
  if (method === "LAST") {
    buckets = (await db.sql.unsafe(`
      SELECT DISTINCT ON (date_trunc($1, recorded_at)) date_trunc($1, recorded_at) AS bucket_start, raw_value AS value, 1 AS sample_count
      FROM historian_measurements
      WHERE machine_id = $2 AND parameter_definition_id = $3 AND recorded_at >= $4 AND recorded_at < $5 AND raw_value IS NOT NULL
      ORDER BY date_trunc($1, recorded_at), recorded_at DESC
    `, [truncUnit, machineId, parameterDefinitionId, from, to])) as unknown as typeof buckets;
  } else {
    buckets = (await db.sql.unsafe(`
      SELECT date_trunc($1, recorded_at) AS bucket_start, ${aggExpr} AS value, COUNT(*) AS sample_count
      FROM historian_measurements
      WHERE machine_id = $2 AND parameter_definition_id = $3 AND recorded_at >= $4 AND recorded_at < $5 AND raw_value IS NOT NULL
      GROUP BY date_trunc($1, recorded_at)
    `, [truncUnit, machineId, parameterDefinitionId, from, to])) as unknown as typeof buckets;
  }

  const now = nowIso();
  for (const b of buckets) {
    if (b.value === null) continue;
    await db.sql`
      INSERT INTO historian_aggregates (id, machine_id, parameter_definition_id, bucket_start, bucket_size, method, value, sample_count, is_demo, created_at, updated_at)
      VALUES (${newId()}, ${machineId}, ${parameterDefinitionId}, ${b.bucket_start}, ${bucketSize}, ${method}, ${b.value}, ${b.sample_count}, false, ${now}, ${now})
      ON CONFLICT (machine_id, parameter_definition_id, bucket_start, bucket_size, method)
      DO UPDATE SET value = EXCLUDED.value, sample_count = EXCLUDED.sample_count, updated_at = ${now}
    `;
  }
  return buckets.length;
}
