import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { systemSettingOut, type SystemSettingRow } from "@/lib/server/serializers";

// NOTE (adaptation disclosed to the user): the ported schema's
// system_settings table has no seed rows and no value_type/description
// columns the original Python model had. Settings here are a flat
// key/value store you create by PATCH-ing a key that doesn't exist yet
// (see settings/[key]/route.ts) rather than a fixed catalog.
export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "settings.read");
  const orgId = scopeOrgId(user);
  const rows = orgId
    ? await db.sql<SystemSettingRow>`SELECT * FROM system_settings WHERE organization_id = ${orgId} OR organization_id IS NULL ORDER BY key`
    : await db.sql<SystemSettingRow>`SELECT * FROM system_settings ORDER BY key`;
  return NextResponse.json(rows.map(systemSettingOut));
});
