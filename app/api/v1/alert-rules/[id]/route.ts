import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { alertRuleOut, type AlertRuleRow } from "@/lib/server/serializers";

async function load(id: string): Promise<AlertRuleRow> {
  const rows = await db.sql<AlertRuleRow>`SELECT * FROM alert_rules WHERE id = ${id}`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Alert rule not found");
  return row;
}

export const GET = withErrorHandling(async (req, { params }) => {
  await requirePermission(req, "alert.read");
  return NextResponse.json(alertRuleOut(await load(params.id)));
});

// A direct PATCH rather than the original's immutable "new version" flow:
// this ported alert_rules table has no version/effective-date columns to
// support versioning, so edits here update the row in place.
export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "alert.write");
  const row = await load(params.id);
  const body = (await req.json()) as {
    name?: string;
    warning_threshold?: number;
    critical_threshold?: number;
    is_active?: boolean;
  };
  const now = nowIso();
  await db.sql`
    UPDATE alert_rules SET
      name = COALESCE(${body.name ?? null}, name),
      warning_threshold = COALESCE(${body.warning_threshold ?? null}, warning_threshold),
      critical_threshold = COALESCE(${body.critical_threshold ?? null}, critical_threshold),
      is_active = COALESCE(${body.is_active ?? null}, is_active),
      updated_at = ${now},
      updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  return NextResponse.json(alertRuleOut(await load(row.id)));
});

export const DELETE = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "alert.delete");
  const row = await load(params.id);
  const now = nowIso();
  await db.sql`UPDATE alert_rules SET is_active = false, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.id}`;
  return new NextResponse(null, { status: 204 });
});
