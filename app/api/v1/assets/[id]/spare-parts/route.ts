import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling, ApiError } from "@/lib/server/http";
import { assetSparePartOut, type AssetSparePartRow } from "@/lib/server/serializers";
import { getAssetOr404, assertAssetInScope } from "@/lib/server/asset-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "asset.read");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(user), asset);
  const rows = await db.sql<AssetSparePartRow>`
    SELECT * FROM asset_spare_parts WHERE asset_id = ${asset.id} ORDER BY created_at DESC
  `;
  return NextResponse.json(rows.map(assetSparePartOut));
});

// Links into the existing spare_parts catalogue rather than duplicating
// it (deviation #9) -- the spare part must belong to the same org as the
// asset, 404 (not 403) on a cross-org reference per established convention.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "asset.write");
  const orgId = scopeOrgId(actor);
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(orgId, asset);

  const body = (await req.json()) as { spare_part_id?: string; quantity_required?: number; notes?: string };
  if (!body.spare_part_id) {
    return errorResponse(400, "INVALID_BODY", "spare_part_id is required");
  }
  const partRows = await db.sql<{ id: string; organization_id: string }>`
    SELECT id, organization_id FROM spare_parts WHERE id = ${body.spare_part_id} AND deleted_at IS NULL
  `;
  const part = partRows[0];
  if (!part) throw new ApiError(404, "NOT_FOUND", "Spare part not found");
  if (orgId !== null && part.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Spare part not found");

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO asset_spare_parts (id, asset_id, spare_part_id, quantity_required, notes, is_demo, created_at, created_by)
    VALUES (${id}, ${asset.id}, ${part.id}, ${body.quantity_required ?? 1}, ${body.notes ?? null}, false, ${now}, ${actor.id})
  `;
  const rows = await db.sql<AssetSparePartRow>`SELECT * FROM asset_spare_parts WHERE id = ${id}`;
  return NextResponse.json(assetSparePartOut(rows[0]), { status: 201 });
});
