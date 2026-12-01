import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { organizationOut, type OrganizationRow } from "@/lib/server/serializers";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "organization.read");
  const orgId = scopeOrgId(user);
  const rows = orgId
    ? await db.sql<OrganizationRow>`SELECT * FROM organizations WHERE id = ${orgId} AND deleted_at IS NULL ORDER BY name`
    : await db.sql<OrganizationRow>`SELECT * FROM organizations WHERE deleted_at IS NULL ORDER BY name`;
  return NextResponse.json(rows.map(organizationOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "organization.write");
  const body = (await req.json()) as { name?: string; code?: string };
  if (!body.name || !body.code) {
    return errorResponse(400, "INVALID_BODY", "name and code are required");
  }
  const existing = await db.sql<{ id: string }>`SELECT id FROM organizations WHERE code = ${body.code} AND deleted_at IS NULL`;
  if (existing.length > 0) {
    return errorResponse(409, "ALREADY_EXISTS", "An organization with this code already exists");
  }
  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO organizations (id, name, code, status, is_active, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${body.name}, ${body.code}, 'ACTIVE', true, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<OrganizationRow>`SELECT * FROM organizations WHERE id = ${id}`;
  return NextResponse.json(organizationOut(rows[0]), { status: 201 });
});
