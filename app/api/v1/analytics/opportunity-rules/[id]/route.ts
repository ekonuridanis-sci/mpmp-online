import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { analyticsOpportunityRuleOut, type AnalyticsOpportunityRuleRow } from "@/lib/server/serializers";
import { getOpportunityRuleOr404, assertOpportunityRuleInScope } from "@/lib/server/analytics-helpers";

const DIRECTIONS = ["LOWER_IS_BETTER", "HIGHER_IS_BETTER"] as const;

export const GET = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.view");
  const row = await getOpportunityRuleOr404(params.id);
  assertOpportunityRuleInScope(scopeOrgId(actor), row);
  return NextResponse.json(analyticsOpportunityRuleOut(row));
});

// Edits NEVER mutate the row in place -- a PATCH inserts a new version
// (version+1, previous_version_id -> old.id) and marks the OLD row
// superseded_by_id -> new.id, excluding it from the "current" listing.
// Same guarantee, and the same superseded_by_id convention, as
// report_archives' regenerate (batch 7).
export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.manage_rules");
  const orgId = scopeOrgId(actor);
  const prior = await getOpportunityRuleOr404(params.id);
  assertOpportunityRuleInScope(orgId, prior);
  if (prior.superseded_by_id) throw new ApiError(409, "ALREADY_SUPERSEDED", "This rule has already been edited into a newer version");

  const body = await req.json();
  const { rule_name, description, kpi_code, direction, threshold_value, min_effect_pct } = body ?? {};
  if (direction !== undefined && !DIRECTIONS.includes(direction)) throw new ApiError(400, "INVALID_BODY", `direction must be one of ${DIRECTIONS.join(", ")}`);

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO analytics_opportunity_rules (id, organization_id, rule_code, rule_name, description, kpi_code, direction, threshold_value, min_effect_pct, status, version, previous_version_id, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${prior.organization_id}, ${prior.rule_code}, ${rule_name ?? prior.rule_name}, ${description !== undefined ? description : prior.description},
            ${kpi_code ?? prior.kpi_code}, ${direction ?? prior.direction}, ${threshold_value ?? prior.threshold_value}, ${min_effect_pct ?? prior.min_effect_pct},
            ${prior.status}, ${prior.version + 1}, ${prior.id}, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  await db.sql`UPDATE analytics_opportunity_rules SET superseded_by_id = ${id}, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${prior.id}`;

  const rows = await db.sql<AnalyticsOpportunityRuleRow>`SELECT * FROM analytics_opportunity_rules WHERE id = ${id}`;
  return NextResponse.json(analyticsOpportunityRuleOut(rows[0]));
});
