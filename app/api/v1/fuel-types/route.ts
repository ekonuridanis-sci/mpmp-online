import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { fuelTypeOut, type FuelTypeRow } from "@/lib/server/serializers";

// organization_id NULL = a global catalogue entry any organization can see
// and attach properties to (see the migration's comment on fuel_types).
export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "fuel.read");
  const orgId = scopeOrgId(user);
  const rows = orgId
    ? await db.sql<FuelTypeRow>`SELECT * FROM fuel_types WHERE (organization_id = ${orgId} OR organization_id IS NULL) AND deleted_at IS NULL ORDER BY name`
    : await db.sql<FuelTypeRow>`SELECT * FROM fuel_types WHERE deleted_at IS NULL ORDER BY name`;
  return NextResponse.json(rows.map(fuelTypeOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "fuel.write");
  const body = (await req.json()) as { code?: string; name?: string; description?: string; organization_id?: string | null };
  if (!body.code || !body.name) {
    return errorResponse(400, "INVALID_BODY", "code and name are required");
  }

  const isSuperAdmin = actor.roles.includes("SUPER_ADMIN");
  const orgId = scopeOrgId(actor);
  const organizationId = isSuperAdmin ? (body.organization_id ?? null) : orgId;

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO fuel_types (id, organization_id, code, name, description, is_active, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${organizationId}, ${body.code}, ${body.name}, ${body.description ?? null}, true, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<FuelTypeRow>`SELECT * FROM fuel_types WHERE id = ${id}`;
  return NextResponse.json(fuelTypeOut(rows[0]), { status: 201 });
});
