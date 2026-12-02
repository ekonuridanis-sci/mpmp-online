import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { performanceTargetOut, type PerformanceTargetRow } from "@/lib/server/serializers";
import { getTargetOr404, assertTargetInScope, DIRECTIONS } from "@/lib/server/targets-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "machine.read");
  const row = await getTargetOr404(params.id);
  assertTargetInScope(scopeOrgId(actor), row);
  return NextResponse.json(performanceTargetOut(row));
});

// A direct in-place edit -- see migration header deviation #3 for why
// this is not versioned the way batch 8's opportunity rules are.
export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "machine.write");
  const orgId = scopeOrgId(actor);
  const row = await getTargetOr404(params.id);
  assertTargetInScope(orgId, row);

  const body = (await req.json()) as {
    target_value?: number;
    unit_label?: string;
    direction?: string;
    excellent_deviation_pct?: number;
    warning_deviation_pct?: number;
    critical_deviation_pct?: number;
    effective_from?: string;
    source?: string;
  };
  if (body.direction !== undefined && !(DIRECTIONS as readonly string[]).includes(body.direction)) {
    return errorResponse(400, "INVALID_BODY", `direction must be one of ${DIRECTIONS.join(", ")}`);
  }

  const now = nowIso();
  await db.sql`
    UPDATE performance_targets SET
      target_value = COALESCE(${body.target_value ?? null}, target_value),
      unit_label = COALESCE(${body.unit_label ?? null}, unit_label),
      direction = COALESCE(${body.direction ?? null}, direction),
      excellent_deviation_pct = COALESCE(${body.excellent_deviation_pct ?? null}, excellent_deviation_pct),
      warning_deviation_pct = COALESCE(${body.warning_deviation_pct ?? null}, warning_deviation_pct),
      critical_deviation_pct = COALESCE(${body.critical_deviation_pct ?? null}, critical_deviation_pct),
      effective_from = COALESCE(${body.effective_from ?? null}, effective_from),
      source = COALESCE(${body.source ?? null}, source),
      updated_at = ${now}, updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  const rows = await db.sql<PerformanceTargetRow>`SELECT * FROM performance_targets WHERE id = ${row.id}`;
  return NextResponse.json(performanceTargetOut(rows[0]));
});

export const DELETE = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "machine.write");
  const orgId = scopeOrgId(actor);
  const row = await getTargetOr404(params.id);
  assertTargetInScope(orgId, row);
  const now = nowIso();
  await db.sql`UPDATE performance_targets SET deleted_at = ${now}, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.id}`;
  return new NextResponse(null, { status: 204 });
});
