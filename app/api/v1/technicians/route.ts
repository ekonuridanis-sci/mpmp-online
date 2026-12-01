import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { technicianOut, type TechnicianRow } from "@/lib/server/serializers";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "maintenance.read");
  const orgId = scopeOrgId(user);
  const rows = orgId
    ? await db.sql<TechnicianRow>`SELECT * FROM technicians WHERE organization_id = ${orgId} AND deleted_at IS NULL ORDER BY name`
    : await db.sql<TechnicianRow>`SELECT * FROM technicians WHERE deleted_at IS NULL ORDER BY name`;
  return NextResponse.json(rows.map(technicianOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "maintenance.write");
  const body = (await req.json()) as {
    code?: string;
    name?: string;
    team?: string;
    department?: string;
    skill_category?: string;
    skill_level?: string;
    certification?: string;
    certification_expiry?: string;
  };
  if (!body.code || !body.name) {
    return errorResponse(400, "INVALID_BODY", "code and name are required");
  }
  const orgId = scopeOrgId(actor);
  if (!orgId) return errorResponse(400, "INVALID_BODY", "A super admin must create technicians within an organization context");

  const existing = await db.sql<{ id: string }>`SELECT id FROM technicians WHERE organization_id = ${orgId} AND code = ${body.code} AND deleted_at IS NULL`;
  if (existing.length > 0) {
    throw new ApiError(409, "ALREADY_EXISTS", "A technician with this code already exists");
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO technicians (id, organization_id, code, name, team, department, skill_category, skill_level, certification, certification_expiry, is_active, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${orgId}, ${body.code}, ${body.name}, ${body.team ?? null}, ${body.department ?? null}, ${body.skill_category ?? null}, ${body.skill_level ?? "TECHNICIAN"}, ${body.certification ?? null}, ${body.certification_expiry ?? null}, true, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<TechnicianRow>`SELECT * FROM technicians WHERE id = ${id}`;
  return NextResponse.json(technicianOut(rows[0]), { status: 201 });
});
