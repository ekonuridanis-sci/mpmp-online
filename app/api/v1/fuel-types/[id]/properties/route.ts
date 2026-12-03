import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { fuelPropertyOut, type FuelPropertyRow, type FuelTypeRow } from "@/lib/server/serializers";

// Security fix (batch 17): same tenant-isolation gap as
// fuel-types/[id]/prices -- see that route's comment for the full
// explanation.
function assertFuelTypeInScope(orgId: string | null, row: FuelTypeRow) {
  if (orgId !== null && row.organization_id !== null && row.organization_id !== orgId) {
    throw new ApiError(404, "NOT_FOUND", "Fuel type not found");
  }
}

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "fuel.read");
  const types = await db.sql<FuelTypeRow>`SELECT * FROM fuel_types WHERE id = ${params.id} AND deleted_at IS NULL`;
  if (!types[0]) throw new ApiError(404, "NOT_FOUND", "Fuel type not found");
  assertFuelTypeInScope(scopeOrgId(user), types[0]);
  const rows = await db.sql<FuelPropertyRow>`
    SELECT * FROM fuel_properties WHERE fuel_type_id = ${params.id} AND deleted_at IS NULL ORDER BY effective_date DESC
  `;
  return NextResponse.json(rows.map(fuelPropertyOut));
});

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "fuel.write");
  const types = await db.sql<FuelTypeRow>`SELECT * FROM fuel_types WHERE id = ${params.id} AND deleted_at IS NULL`;
  const fuelType = types[0];
  if (!fuelType) throw new ApiError(404, "NOT_FOUND", "Fuel type not found");
  assertFuelTypeInScope(scopeOrgId(actor), fuelType);

  const body = (await req.json()) as {
    property_type?: string;
    value?: number;
    unit?: string;
    source?: string;
    source_reference?: string;
    effective_date?: string;
    expiry_date?: string;
  };
  if (!body.property_type || body.value === undefined || !body.unit || !body.source || !body.effective_date) {
    return errorResponse(400, "INVALID_BODY", "property_type, value, unit, source and effective_date are required");
  }

  const orgId = scopeOrgId(actor);
  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO fuel_properties (id, fuel_type_id, organization_id, property_type, value, unit, source, source_reference, effective_date, expiry_date, is_active, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${fuelType.id}, ${orgId}, ${body.property_type}, ${body.value}, ${body.unit}, ${body.source}, ${body.source_reference ?? null}, ${body.effective_date}, ${body.expiry_date ?? null}, true, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<FuelPropertyRow>`SELECT * FROM fuel_properties WHERE id = ${id}`;
  return NextResponse.json(fuelPropertyOut(rows[0]), { status: 201 });
});
