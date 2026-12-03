import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { emissionFactorOut, type EmissionFactorRow, type FuelTypeRow } from "@/lib/server/serializers";

// Administration for emission_factors (batch 14) -- this table has
// existed, unmanaged, since the very first migration. See
// db/migrations/20261203180000_add_fuel_energy_pricing_emission_admin.sql
// for the full disclosed-deviations header, in particular: fuel_type_code
// (the integer the calculation engine actually keys on, matched against
// the "Fuel Type" measurement parameter an operator enters per batch) is
// assigned automatically here, not typed by the admin.
export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "fuel.read");
  const orgId = scopeOrgId(user);
  const rows = orgId
    ? await db.sql<EmissionFactorRow>`SELECT * FROM emission_factors WHERE (organization_id = ${orgId} OR organization_id IS NULL) AND deleted_at IS NULL ORDER BY fuel_name`
    : await db.sql<EmissionFactorRow>`SELECT * FROM emission_factors WHERE deleted_at IS NULL ORDER BY fuel_name`;
  return NextResponse.json(rows.map(emissionFactorOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "fuel.write");
  const body = (await req.json()) as {
    fuel_type_id?: string;
    fuel_name?: string;
    co2_kg_per_gj?: number;
    ch4_kg_per_gj?: number;
    n2o_kg_per_gj?: number;
    gwp_ch4?: number;
    gwp_n2o?: number;
  };
  if (
    !body.fuel_type_id ||
    body.co2_kg_per_gj === undefined ||
    body.ch4_kg_per_gj === undefined ||
    body.n2o_kg_per_gj === undefined ||
    body.gwp_ch4 === undefined ||
    body.gwp_n2o === undefined
  ) {
    return errorResponse(400, "INVALID_BODY", "fuel_type_id, co2_kg_per_gj, ch4_kg_per_gj, n2o_kg_per_gj, gwp_ch4 and gwp_n2o are required");
  }

  const fuelTypes = await db.sql<FuelTypeRow>`SELECT * FROM fuel_types WHERE id = ${body.fuel_type_id} AND deleted_at IS NULL`;
  const fuelType = fuelTypes[0];
  if (!fuelType) throw new ApiError(404, "NOT_FOUND", "Fuel type not found");

  const existingForFuelType = await db.sql<{ id: string }>`SELECT id FROM emission_factors WHERE fuel_type_id = ${fuelType.id} AND deleted_at IS NULL`;
  if (existingForFuelType[0]) {
    return errorResponse(409, "ALREADY_EXISTS", "An emission factor already exists for this fuel type -- use PATCH to update it");
  }

  const orgId = scopeOrgId(actor);
  const codeRows = await db.sql<{ next_code: number }>`SELECT COALESCE(MAX(fuel_type_code), 0) + 1 AS next_code FROM emission_factors`;
  const fuelTypeCode = codeRows[0].next_code;

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO emission_factors (id, fuel_type_code, fuel_type_id, organization_id, fuel_name, co2_kg_per_gj, ch4_kg_per_gj, n2o_kg_per_gj, gwp_ch4, gwp_n2o, is_active, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${fuelTypeCode}, ${fuelType.id}, ${orgId}, ${body.fuel_name ?? fuelType.name}, ${body.co2_kg_per_gj}, ${body.ch4_kg_per_gj}, ${body.n2o_kg_per_gj}, ${body.gwp_ch4}, ${body.gwp_n2o}, true, false, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<EmissionFactorRow>`SELECT * FROM emission_factors WHERE id = ${id}`;
  return NextResponse.json(emissionFactorOut(rows[0]), { status: 201 });
});
