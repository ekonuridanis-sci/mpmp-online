import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { analyticsSavingsRecordOut, type AnalyticsSavingsRecordRow } from "@/lib/server/serializers";
import { scopedMachineOr404 } from "@/lib/server/analytics-helpers";
import { resolvePeriod, PERIOD_PRESETS, type PeriodPreset } from "@/lib/server/reporting-helpers";

const TIERS = ["POTENTIAL", "AVOIDED"] as const; // VERIFIED is reachable ONLY via POST /savings/{id}/verify

export const GET = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.view");
  const orgId = scopeOrgId(actor);
  const machine = await scopedMachineOr404(params.id, orgId);
  const rows = await db.sql<AnalyticsSavingsRecordRow>`SELECT * FROM analytics_savings_records WHERE machine_id = ${machine.id} ORDER BY created_at DESC`;
  return NextResponse.json(rows.map(analyticsSavingsRecordOut));
});

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "analytics.run");
  const orgId = scopeOrgId(actor);
  const machine = await scopedMachineOr404(params.id, orgId);
  const body = await req.json();
  const { opportunity_id, kpi_code, tier, estimated_value, unit, period_preset } = body ?? {};
  if (!kpi_code || !unit) throw new ApiError(400, "INVALID_BODY", "kpi_code and unit are required");
  if (!TIERS.includes(tier)) throw new ApiError(400, "INVALID_BODY", `tier must be one of ${TIERS.join(", ")} (VERIFIED is set only via POST /savings/{id}/verify)`);
  if (typeof estimated_value !== "number") throw new ApiError(400, "INVALID_BODY", "estimated_value is required and must be a number");
  if (!PERIOD_PRESETS.includes(period_preset)) throw new ApiError(400, "INVALID_BODY", `period_preset must be one of ${PERIOD_PRESETS.join(", ")}`);

  const { start, end } = resolvePeriod(period_preset as PeriodPreset);
  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO analytics_savings_records (id, machine_id, organization_id, opportunity_id, kpi_code, tier, estimated_value, unit, period_start, period_end, is_demo, created_at, created_by)
    VALUES (${id}, ${machine.id}, ${machine.organization_id}, ${opportunity_id ?? null}, ${kpi_code}, ${tier}, ${estimated_value}, ${unit}, ${start}, ${end}, ${machine.is_demo}, ${now}, ${actor.id})
  `;
  const rows = await db.sql<AnalyticsSavingsRecordRow>`SELECT * FROM analytics_savings_records WHERE id = ${id}`;
  return NextResponse.json(analyticsSavingsRecordOut(rows[0]), { status: 201 });
});
