import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { gwpFactorOut, type GwpFactorRow } from "@/lib/server/serializers";

// Global Warming Potential reference constants (batch 14). Stored in the
// database per the original blueprint's own requirement that GWP never be
// hardcoded, since different reporting schemes require different IPCC
// Assessment Report versions. ADMIN-TIME REFERENCE ONLY in this batch --
// read here to help fill in a new emission factor's own gwp_ch4/gwp_n2o
// columns -- not live-joined into the emission calculation engine
// (migration deviation #1). Read-only on the 12 seeded IPCC rows; this
// route only supports adding a new (gas, version) pair that doesn't
// already exist, not editing or removing a seeded constant.
export const GET = withErrorHandling(async (req) => {
  await requirePermission(req, "fuel.read");
  const rows = await db.sql<GwpFactorRow>`SELECT * FROM gwp_factors ORDER BY gas, gwp_version`;
  return NextResponse.json(rows.map(gwpFactorOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "fuel.write");
  const body = (await req.json()) as { gas?: string; gwp_version?: string; value?: number; source?: string };
  if (!body.gas || !body.gwp_version || body.value === undefined || !body.source) {
    return errorResponse(400, "INVALID_BODY", "gas, gwp_version, value and source are required");
  }
  const existing = await db.sql<{ id: string }>`SELECT id FROM gwp_factors WHERE gas = ${body.gas} AND gwp_version = ${body.gwp_version}`;
  if (existing[0]) {
    return errorResponse(409, "ALREADY_EXISTS", `A GWP factor for ${body.gas}/${body.gwp_version} already exists`);
  }
  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO gwp_factors (id, gas, gwp_version, value, source, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${body.gas}, ${body.gwp_version}, ${body.value}, ${body.source}, false, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<GwpFactorRow>`SELECT * FROM gwp_factors WHERE id = ${id}`;
  return NextResponse.json(gwpFactorOut(rows[0]), { status: 201 });
});
