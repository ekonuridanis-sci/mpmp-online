import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { emissionFactorOut, type EmissionFactorRow } from "@/lib/server/serializers";

async function getOr404(id: string): Promise<EmissionFactorRow> {
  const rows = await db.sql<EmissionFactorRow>`SELECT * FROM emission_factors WHERE id = ${id} AND deleted_at IS NULL`;
  if (!rows[0]) throw new ApiError(404, "NOT_FOUND", "Emission factor not found");
  return rows[0];
}

export const GET = withErrorHandling(async (req, { params }) => {
  await requirePermission(req, "fuel.read");
  return NextResponse.json(emissionFactorOut(await getOr404(params.id)));
});

export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "fuel.write");
  const row = await getOr404(params.id);
  const body = (await req.json()) as {
    fuel_name?: string;
    co2_kg_per_gj?: number;
    ch4_kg_per_gj?: number;
    n2o_kg_per_gj?: number;
    gwp_ch4?: number;
    gwp_n2o?: number;
    is_active?: boolean;
  };
  const now = nowIso();
  await db.sql`
    UPDATE emission_factors SET
      fuel_name = COALESCE(${body.fuel_name ?? null}, fuel_name),
      co2_kg_per_gj = COALESCE(${body.co2_kg_per_gj ?? null}, co2_kg_per_gj),
      ch4_kg_per_gj = COALESCE(${body.ch4_kg_per_gj ?? null}, ch4_kg_per_gj),
      n2o_kg_per_gj = COALESCE(${body.n2o_kg_per_gj ?? null}, n2o_kg_per_gj),
      gwp_ch4 = COALESCE(${body.gwp_ch4 ?? null}, gwp_ch4),
      gwp_n2o = COALESCE(${body.gwp_n2o ?? null}, gwp_n2o),
      is_active = COALESCE(${body.is_active ?? null}, is_active),
      updated_at = ${now},
      updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  return NextResponse.json(emissionFactorOut(await getOr404(row.id)));
});

export const DELETE = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "fuel.delete");
  const row = await getOr404(params.id);
  const now = nowIso();
  await db.sql`UPDATE emission_factors SET deleted_at = ${now}, is_active = false, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.id}`;
  return new NextResponse(null, { status: 204 });
});
