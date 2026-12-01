import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { conditionRuleOut, type ConditionRuleRow } from "@/lib/server/serializers";

async function load(id: string): Promise<ConditionRuleRow> {
  const rows = await db.sql<ConditionRuleRow>`SELECT * FROM condition_rules WHERE id = ${id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Condition rule not found");
  return row;
}

export const GET = withErrorHandling(async (req, { params }) => {
  await requirePermission(req, "condition.view");
  return NextResponse.json(conditionRuleOut(await load(params.id)));
});

export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "condition.write");
  const row = await load(params.id);
  const body = (await req.json()) as {
    name?: string;
    warning_threshold?: number;
    critical_threshold?: number;
    is_enabled?: boolean;
  };
  const now = nowIso();
  await db.sql`
    UPDATE condition_rules SET
      name = COALESCE(${body.name ?? null}, name),
      warning_threshold = COALESCE(${body.warning_threshold ?? null}, warning_threshold),
      critical_threshold = COALESCE(${body.critical_threshold ?? null}, critical_threshold),
      is_enabled = COALESCE(${body.is_enabled ?? null}, is_enabled),
      updated_at = ${now},
      updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  return NextResponse.json(conditionRuleOut(await load(row.id)));
});

export const DELETE = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "condition.write");
  const row = await load(params.id);
  const now = nowIso();
  await db.sql`UPDATE condition_rules SET deleted_at = ${now}, is_enabled = false, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.id}`;
  return new NextResponse(null, { status: 204 });
});
