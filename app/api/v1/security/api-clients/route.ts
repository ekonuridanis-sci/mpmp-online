import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { apiClientOut, type ApiClientRow } from "@/lib/server/api-keys";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "security.api.manage");
  const orgId = scopeOrgId(user);
  const rows = orgId
    ? await db.sql<ApiClientRow>`SELECT * FROM api_clients WHERE organization_id = ${orgId} AND deleted_at IS NULL ORDER BY name`
    : await db.sql<ApiClientRow>`SELECT * FROM api_clients WHERE deleted_at IS NULL ORDER BY name`;
  return NextResponse.json(rows.map(apiClientOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "security.api.manage");
  const body = (await req.json()) as { name?: string; description?: string; organization_id?: string };
  if (!body.name) {
    return errorResponse(400, "INVALID_BODY", "name is required");
  }

  const isSuperAdmin = actor.roles.includes("SUPER_ADMIN");
  const orgId = scopeOrgId(actor);
  let organizationId: string;
  if (isSuperAdmin) {
    if (!body.organization_id) {
      return errorResponse(400, "INVALID_BODY", "organization_id is required");
    }
    organizationId = body.organization_id;
  } else {
    if (body.organization_id && body.organization_id !== orgId) {
      throw new ApiError(403, "FORBIDDEN", "Cannot create an API client outside your own organization");
    }
    organizationId = orgId as string;
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO api_clients (id, organization_id, name, description, is_active, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${organizationId}, ${body.name}, ${body.description ?? null}, true, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<ApiClientRow>`SELECT * FROM api_clients WHERE id = ${id}`;
  return NextResponse.json(apiClientOut(rows[0]), { status: 201 });
});
