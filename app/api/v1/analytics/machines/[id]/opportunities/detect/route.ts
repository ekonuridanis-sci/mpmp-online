import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { withErrorHandling } from "@/lib/server/http";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { analyticsOpportunityOut, type AnalyticsOpportunityRow, type AnalyticsOpportunityRuleRow } from "@/lib/server/serializers";
import { scopedMachineOr404, fetchKpiSeries, seriesSufficiency } from "@/lib/server/analytics-helpers";
import { oneSampleTTest, scoreOpportunityConfidence } from "@/lib/server/analytics-engine";
import { resolvePeriod } from "@/lib/server/reporting-helpers";

const DETECTION_WINDOW = "LAST_30_DAYS" as const;

// THRESHOLD_BREACH detection -- the one real detection method this batch
// ports (see migration header, deviation #4). For every ACTIVE opportunity
// rule visible to this machine's organization (org-specific or
// platform-wide), compares the KPI's real period average against the
// rule's threshold+direction (same breach convention as
// lib/server/services/alert_service.ts), and -- when the breach clears the
// rule's min_effect_pct -- runs a genuine one-sample t-test of the period's
// real values against the threshold to get an honest p-value, then scores
// confidence from that p-value plus data-sufficiency plus effect size
// (scoreOpportunityConfidence -- identical thresholds to the original).
// Never fabricates a number: a rule that doesn't clear its own
// min_effect_pct simply produces no opportunity.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.run");
  const orgId = scopeOrgId(actor);
  const machine = await scopedMachineOr404(params.id, orgId);

  const rules = await db.sql<AnalyticsOpportunityRuleRow>`
    SELECT * FROM analytics_opportunity_rules
    WHERE deleted_at IS NULL AND superseded_by_id IS NULL AND status = 'ACTIVE'
      AND (organization_id = ${machine.organization_id} OR organization_id IS NULL)
  `;

  const { start, end } = resolvePeriod(DETECTION_WINDOW);
  const now = nowIso();
  const results: AnalyticsOpportunityRow[] = [];

  for (const rule of rules) {
    const series = await fetchKpiSeries(machine.id, rule.kpi_code, start, end);
    if (series.length === 0) continue;
    const values = series.map((p) => p.value);
    const mean = values.reduce((s, v) => s + v, 0) / values.length;
    const threshold = parseFloat(rule.threshold_value);
    const breached = rule.direction === "LOWER_IS_BETTER" ? mean < threshold : mean > threshold;
    if (!breached) continue;
    const effectPct = threshold !== 0 ? (Math.abs(mean - threshold) / Math.abs(threshold)) * 100 : 0;
    if (effectPct < parseFloat(rule.min_effect_pct)) continue;

    const { sufficiency } = seriesSufficiency(series);
    const tTest = oneSampleTTest(values, threshold);
    const confidence = scoreOpportunityConfidence(sufficiency, effectPct, tTest.pValue);

    // Reuse an existing OPEN opportunity for this (machine, rule) instead
    // of spamming a new row every detect run -- same "one open row, reused"
    // discipline alert_service.ts already uses for alerts.
    const existing = await db.sql<AnalyticsOpportunityRow>`
      SELECT * FROM analytics_opportunities WHERE machine_id = ${machine.id} AND opportunity_rule_id = ${rule.id} AND status = 'OPEN'
    `;
    const details = {
      baseline_value: threshold,
      current_value: mean,
      effect_pct: Number(effectPct.toFixed(2)),
      data_sufficiency: sufficiency,
      p_value: tTest.pValue,
      n: tTest.n,
      message: `${rule.rule_name}: real period average ${mean.toFixed(2)} vs. threshold ${threshold} (${effectPct.toFixed(1)}% effect).`,
    };
    if (existing[0]) {
      await db.sql`UPDATE analytics_opportunities SET confidence = ${confidence}, details = ${JSON.stringify(details)}, detected_at = ${now} WHERE id = ${existing[0].id}`;
      const refreshed = await db.sql<AnalyticsOpportunityRow>`SELECT * FROM analytics_opportunities WHERE id = ${existing[0].id}`;
      results.push(refreshed[0]);
    } else {
      const id = newId();
      await db.sql`
        INSERT INTO analytics_opportunities (id, machine_id, organization_id, opportunity_rule_id, kpi_code, confidence, status, details, detected_at, is_demo)
        VALUES (${id}, ${machine.id}, ${machine.organization_id}, ${rule.id}, ${rule.kpi_code}, ${confidence}, 'OPEN', ${JSON.stringify(details)}, ${now}, ${machine.is_demo})
      `;
      const created = await db.sql<AnalyticsOpportunityRow>`SELECT * FROM analytics_opportunities WHERE id = ${id}`;
      results.push(created[0]);
    }
  }

  if (results.length === 0) {
    return NextResponse.json({ opportunities: [], message: "No active opportunity rule was breached by this machine's real data over the last 30 days." });
  }
  return NextResponse.json({ opportunities: results.map(analyticsOpportunityOut) });
});
