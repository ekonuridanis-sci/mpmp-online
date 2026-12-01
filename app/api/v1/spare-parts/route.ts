import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { sparePartOut, type SparePartRow } from "@/lib/server/serializers";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "maintenance.read");
  const orgId = scopeOrgId(user);
  const rows = orgId
    ? await db.sql<SparePartRow>`SELECT * FROM spare_parts WHERE organization_id = ${orgId} AND deleted_at IS NULL ORDER BY name`
    : await db.sql<SparePartRow>`SELECT * FROM spare_parts WHERE deleted_at IS NULL ORDER BY name`;
  return NextResponse.json(rows.map(sparePartOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "maintenance.write");
  const body = (await req.json()) as {
    part_number?: string;
    name?: string;
    category?: string;
    machine_type_id?: string;
    unit?: string;
    min_stock?: number;
    max_stock?: number;
    current_stock?: number;
    reorder_point?: number;
    unit_cost?: number;
    currency?: string;
  };
  if (!body.part_number || !body.name || !body.unit) {
    return errorResponse(400, "INVALID_BODY", "part_number, name and unit are required");
  }
  const orgId = scopeOrgId(actor);
  if (!orgId) return errorResponse(400, "INVALID_BODY", "A super admin must create spare parts within an organization context");

  const existing = await db.sql<{ id: string }>`SELECT id FROM spare_parts WHERE organization_id = ${orgId} AND part_number = ${body.part_number} AND deleted_at IS NULL`;
  if (existing.length > 0) {
    throw new ApiError(409, "ALREADY_EXISTS", "A spare part with this part number already exists");
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO spare_parts (id, organization_id, part_number, name, category, machine_type_id, unit, min_stock, max_stock, current_stock, reorder_point, unit_cost, currency, is_active, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${orgId}, ${body.part_number}, ${body.name}, ${body.category ?? null}, ${body.machine_type_id ?? null}, ${body.unit}, ${body.min_stock ?? 0}, ${body.max_stock ?? null}, ${body.current_stock ?? 0}, ${body.reorder_point ?? 0}, ${body.unit_cost ?? null}, ${body.currency ?? "USD"}, true, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<SparePartRow>`SELECT * FROM spare_parts WHERE id = ${id}`;
  return NextResponse.json(sparePartOut(rows[0]), { status: 201 });
});
