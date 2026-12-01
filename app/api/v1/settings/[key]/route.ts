import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { systemSettingOut, type SystemSettingRow } from "@/lib/server/serializers";

// PATCH upserts: create the key if it doesn't exist yet, update it if it
// does. The original backend only supported updating a pre-seeded key, but
// this ported table ships with zero seed rows, so upsert is what makes the
// Settings page usable at all.
export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "settings.write");
  const body = (await req.json()) as { value?: string };
  if (body.value === undefined || body.value === null) {
    return errorResponse(400, "INVALID_BODY", "value is required");
  }

  const orgId = scopeOrgId(actor);
  const key = decodeURIComponent(params.key);
  const now = nowIso();

  const existing = orgId
    ? await db.sql<SystemSettingRow>`SELECT * FROM system_settings WHERE key = ${key} AND organization_id = ${orgId}`
    : await db.sql<SystemSettingRow>`SELECT * FROM system_settings WHERE key = ${key} AND organization_id IS NULL`;

  if (existing.length > 0) {
    await db.sql`
      UPDATE system_settings SET value = ${body.value}, updated_at = ${now}, updated_by = ${actor.id}
      WHERE id = ${existing[0].id}
    `;
    const rows = await db.sql<SystemSettingRow>`SELECT * FROM system_settings WHERE id = ${existing[0].id}`;
    return NextResponse.json(systemSettingOut(rows[0]));
  }

  const id = newId();
  await db.sql`
    INSERT INTO system_settings (id, organization_id, key, value, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${orgId}, ${key}, ${body.value}, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<SystemSettingRow>`SELECT * FROM system_settings WHERE id = ${id}`;
  return NextResponse.json(systemSettingOut(rows[0]), { status: 201 });
});
