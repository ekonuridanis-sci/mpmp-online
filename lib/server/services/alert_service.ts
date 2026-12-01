// Ported from the Python backend's app/services/alert_service.py --
// simplified alert evaluation (LIMIT rules only, one open alert per
// (rule_id, machine_id), updated in place / auto-resolved).
import { db, newId, nowIso } from "../db";
import type { KpiResult } from "../calculations/boiler_v1";

interface AlertRuleRow {
  id: string;
  name: string;
  kpi_code: string;
  direction: string;
  warning_threshold: string | null;
  critical_threshold: string | null;
}

interface ExistingAlertRow {
  id: string;
}

export async function evaluateBatch(machineId: string, batchId: string, kpiResults: KpiResult[]): Promise<void> {
  const rules = await db.sql<AlertRuleRow>`
    SELECT id, name, kpi_code, direction, warning_threshold, critical_threshold
    FROM alert_rules WHERE is_active = true
  `;
  const byKpi = new Map(kpiResults.map((r) => [r.kpi_code, r]));

  for (const rule of rules) {
    const result = byKpi.get(rule.kpi_code);
    const existingRows = await db.sql<ExistingAlertRow>`
      SELECT id FROM alerts WHERE rule_id = ${rule.id} AND machine_id = ${machineId} AND status = 'OPEN'
    `;
    const existing = existingRows[0] ?? null;

    if (!result || result.status !== "CALCULATED" || result.value === null) {
      // can't evaluate -- leave any existing open alert as-is (no new evidence either way)
      continue;
    }

    const value = result.value;
    const warn = rule.warning_threshold !== null ? parseFloat(rule.warning_threshold) : null;
    const crit = rule.critical_threshold !== null ? parseFloat(rule.critical_threshold) : null;
    let severity: "CRITICAL" | "WARNING" | null = null;
    if (rule.direction === "LOWER_IS_BETTER") {
      if (crit !== null && value < crit) severity = "CRITICAL";
      else if (warn !== null && value < warn) severity = "WARNING";
    } else {
      // HIGHER_IS_BETTER (breach = too high)
      if (crit !== null && value > crit) severity = "CRITICAL";
      else if (warn !== null && value > warn) severity = "WARNING";
    }

    if (severity) {
      const message = `${rule.name}: ${value.toFixed(2)} breaches ${severity.toLowerCase()} threshold`;
      if (existing) {
        await db.sql`
          UPDATE alerts SET severity = ${severity}, value = ${value}, message = ${message},
            batch_id = ${batchId}, updated_at = now()
          WHERE id = ${existing.id}
        `;
      } else {
        await db.sql`
          INSERT INTO alerts (id, rule_id, machine_id, batch_id, kpi_code, severity, status, value, message, created_at, updated_at)
          VALUES (${newId()}, ${rule.id}, ${machineId}, ${batchId}, ${rule.kpi_code}, ${severity}, 'OPEN', ${value}, ${message}, ${nowIso()}, ${nowIso()})
        `;
      }
    } else if (existing) {
      await db.sql`UPDATE alerts SET status = 'RESOLVED', updated_at = now() WHERE id = ${existing.id}`;
    }
  }
}
