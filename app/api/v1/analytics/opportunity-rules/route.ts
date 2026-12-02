import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { analyticsOpportunityRuleOut, type AnalyticsOpportunityRuleRow } from "@/lib/server/serializers";

const DIRECTIONS = ["LOWER_IS_BETTER", "HIGHER_IS_BETTER"] as const;

// Org-scoped rows + platform-wide (organization_id IS NULL) templates any
// organization can use -- same convention as report_definitions.
export const GET = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "analytics.view");
  const orgId = scopeOrgId(actor);
  const rows = orgId
    ? await db.sql<AnalyticsOpportunityRuleRow>`
        SELECT * FROM analytics_opportunity_rules WHERE deleted_at IS NULL AND superseded_by_id IS NULL
          AND (organization_id = ${orgId} OR organization_id IS NULL) ORDER BY rule_name
      `
    : await db.sql<AnalyticsOpportunityRuleRow>`SELECT * FROM analytics_opportunity_rules WHERE deleted_at IS NULL AND superseded_by_id IS NULL ORDER BY rule_name`;
  return NextResponse.json(rows.map(analyticsOpportunityRuleOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "analytics.manage_rules");
  const orgId = scopeOrgId(actor);
  const body = await req.json();
  const { rule_code, rule_name, description, kpi_code, direction, threshold_value, min_effect_pct = 5.0, organization_id } = body ?? {};
  if (!rule_code || !rule_name || !kpi_code) throw new ApiError(400, "INVALID_BODY", "rule_code, rule_name, and kpi_code are required");
  if (!DIRECTIONS.includes(direction)) throw new ApiError(400, "INVALID_BODY", `direction must be one of ${DIRECTIONS.join(", ")}`);
  if (typeof threshold_value !== "number") throw new ApiError(400, "INVALID_BODY", "threshold_value is required and must be a number");

  let resolvedOrgId: string | null;
  if (actor.roles.includes("SUPER_ADMIN")) {
    resolvedOrgId = organization_id ?? null;
  } else {
    resolvedOrgId = orgId;
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO analytics_opportunity_rules (id, organization_id, rule_code, rule_name, description, kpi_code, direction, threshold_value, min_effect_pct, status, version, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${resolvedOrgId}, ${rule_code}, ${rule_name}, ${description ?? null}, ${kpi_code}, ${direction}, ${threshold_value}, ${min_effect_pct}, 'ACTIVE', 1, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<AnalyticsOpportunityRuleRow>`SELECT * FROM analytics_opportunity_rules WHERE id = ${id}`;
  return NextResponse.json(analyticsOpportunityRuleOut(rows[0]), { status: 201 });
});
