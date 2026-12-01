import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { assetSpecificationOut, type AssetSpecificationRow } from "@/lib/server/serializers";
import { getAssetOr404, assertAssetInScope } from "@/lib/server/asset-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "asset.read");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(user), asset);
  const rows = await db.sql<AssetSpecificationRow>`
    SELECT * FROM asset_specifications WHERE asset_id = ${asset.id} ORDER BY specification_code, effective_date DESC
  `;
  return NextResponse.json(rows.map(assetSpecificationOut));
});

// No versioning (see the migration's deviation notes): rows are simply
// appended, ordered by effective_date -- the most recent one for a given
// specification_code is the one to treat as current.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "asset.write");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(actor), asset);

  const body = (await req.json()) as {
    specification_code?: string;
    specification_name?: string;
    value?: string;
    unit?: string;
    source?: string;
    effective_date?: string;
  };
  if (!body.specification_code || !body.specification_name || !body.value || !body.effective_date) {
    return errorResponse(400, "INVALID_BODY", "specification_code, specification_name, value and effective_date are required");
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO asset_specifications (id, asset_id, specification_code, specification_name, value, unit, source, effective_date, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${asset.id}, ${body.specification_code}, ${body.specification_name}, ${body.value}, ${body.unit ?? null}, ${body.source ?? null}, ${body.effective_date}, false, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<AssetSpecificationRow>`SELECT * FROM asset_specifications WHERE id = ${id}`;
  return NextResponse.json(assetSpecificationOut(rows[0]), { status: 201 });
});
