import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { energyPriceOut, type EnergyPriceRow } from "@/lib/server/serializers";

// Electricity tariff, organization-scoped only (migration deviation #6 --
// there is no "electricity type" catalogue to key this to).
export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "fuel.read");
  const orgId = scopeOrgId(user);
  const rows = orgId
    ? await db.sql<EnergyPriceRow>`SELECT * FROM energy_prices WHERE organization_id = ${orgId} AND deleted_at IS NULL ORDER BY effective_date DESC`
    : await db.sql<EnergyPriceRow>`SELECT * FROM energy_prices WHERE deleted_at IS NULL ORDER BY effective_date DESC`;
  return NextResponse.json(rows.map(energyPriceOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "fuel.write");
  const body = (await req.json()) as {
    energy_type?: string;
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
    INSERT INTO energy_prices (id, organization_id, energy_type, price, currency, unit, source, source_reference, effective_date, expiry_date, is_active, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${orgId}, ${body.energy_type ?? "ELECTRICITY"}, ${body.price}, ${body.currency}, ${body.unit}, ${body.source}, ${body.source_reference ?? null}, ${body.effective_date}, ${body.expiry_date ?? null}, true, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<EnergyPriceRow>`SELECT * FROM energy_prices WHERE id = ${id}`;
  return NextResponse.json(energyPriceOut(rows[0]), { status: 201 });
});
