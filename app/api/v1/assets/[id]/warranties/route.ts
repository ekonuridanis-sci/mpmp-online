import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { assetWarrantyOut, type AssetWarrantyRow } from "@/lib/server/serializers";
import { getAssetOr404, assertAssetInScope } from "@/lib/server/asset-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "asset.read");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(user), asset);
  const rows = await db.sql<AssetWarrantyRow>`SELECT * FROM asset_warranties WHERE asset_id = ${asset.id} ORDER BY end_date DESC`;
  return NextResponse.json(rows.map(assetWarrantyOut));
});

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "asset.write");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(actor), asset);

  const body = (await req.json()) as {
    provider?: string;
    warranty_type?: string;
    start_date?: string;
    end_date?: string;
    coverage?: string;
    terms?: string;
  };
  if (!body.provider || !body.warranty_type || !body.start_date || !body.end_date) {
    return errorResponse(400, "INVALID_BODY", "provider, warranty_type, start_date and end_date are required");
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO asset_warranties (id, asset_id, provider, warranty_type, start_date, end_date, coverage, terms, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${asset.id}, ${body.provider}, ${body.warranty_type}, ${body.start_date}, ${body.end_date}, ${body.coverage ?? null}, ${body.terms ?? null}, false, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<AssetWarrantyRow>`SELECT * FROM asset_warranties WHERE id = ${id}`;
  return NextResponse.json(assetWarrantyOut(rows[0]), { status: 201 });
});
