import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { fuelPriceOut, type FuelPriceRow, type FuelTypeRow } from "@/lib/server/serializers";

// Fuel price catalogue (batch 14) -- mirrors fuel-types/[id]/properties
// exactly: a versioned, sourced, dated attribute of a fuel type, never a
// single current number silently overwritten.

// Security fix (batch 17): fuel_types.organization_id is nullable (NULL =
// a global catalogue entry, per GET /fuel-types' own
// `organization_id = orgId OR organization_id IS NULL` scoping). This
// route's fuel-type lookup had no equivalent check -- any authenticated
// user holding fuel.read/write could read or add a price entry to
// another organization's own (non-global) fuel type just by knowing/
// guessing its UUID.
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
  const rows = await db.sql<FuelPriceRow>`
    SELECT * FROM fuel_prices WHERE fuel_type_id = ${params.id} AND deleted_at IS NULL ORDER BY effective_date DESC
  `;
  return NextResponse.json(rows.map(fuelPriceOut));
});

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "fuel.write");
  const types = await db.sql<FuelTypeRow>`SELECT * FROM fuel_types WHERE id = ${params.id} AND deleted_at IS NULL`;
  const fuelType = types[0];
  if (!fuelType) throw new ApiError(404, "NOT_FOUND", "Fuel type not found");
  assertFuelTypeInScope(scopeOrgId(actor), fuelType);

  const body = (await req.json()) as {
    price?: number;
    currency?: string;
    unit?: string;
    source?: string;
    source_reference?: string;
    effective_date?: string;
    expiry_date?: string;
  };
  if (body.price === undefined || !body.currency || !body.unit || !body.source || !body.effective_date) {
    return errorResponse(400, "INVALID_BODY", "price, currency, unit, source and effective_date are required");
  }

  const orgId = scopeOrgId(actor);
  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO fuel_prices (id, fuel_type_id, organization_id, price, currency, unit, source, source_reference, effective_date, expiry_date, is_active, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${fuelType.id}, ${orgId}, ${body.price}, ${body.currency}, ${body.unit}, ${body.source}, ${body.source_reference ?? null}, ${body.effective_date}, ${body.expiry_date ?? null}, true, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<FuelPriceRow>`SELECT * FROM fuel_prices WHERE id = ${id}`;
  return NextResponse.json(fuelPriceOut(rows[0]), { status: 201 });
});
