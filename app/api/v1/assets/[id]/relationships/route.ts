import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { assetRelationshipOut, type AssetRelationshipRow } from "@/lib/server/serializers";
import { getAssetOr404, assertAssetInScope, RELATIONSHIP_TYPES } from "@/lib/server/asset-helpers";

// Lists every relationship where this asset is on either side (asset_id
// or related_asset_id), so an asset's profile page can show both "this is
// PART_OF X" and "these are PART_OF this" without a second call.
export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "asset.read");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(user), asset);
  const rows = await db.sql<AssetRelationshipRow>`
    SELECT * FROM asset_relationships WHERE asset_id = ${asset.id} OR related_asset_id = ${asset.id} ORDER BY created_at DESC
  `;
  return NextResponse.json(rows.map(assetRelationshipOut));
});

// Creates a new ACTIVE relationship with this asset as the subject
// (asset_id) -- see the migration header's deviation #4 for why there is
// no "edit with versioning" here, only create + end.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "asset.write");
  const orgId = scopeOrgId(actor);
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(orgId, asset);

  const body = (await req.json()) as { related_asset_id?: string; relationship_type?: string; notes?: string; effective_from?: string };
  if (!body.related_asset_id || !body.relationship_type) {
    return errorResponse(400, "INVALID_BODY", "related_asset_id and relationship_type are required");
  }
  if (!(RELATIONSHIP_TYPES as readonly string[]).includes(body.relationship_type)) {
    return errorResponse(400, "INVALID_BODY", `relationship_type must be one of ${RELATIONSHIP_TYPES.join(", ")}`);
  }
  if (body.related_asset_id === asset.id) {
    return errorResponse(400, "INVALID_BODY", "An asset cannot have a relationship with itself");
  }
  const related = await getAssetOr404(body.related_asset_id);
  assertAssetInScope(orgId, related);

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO asset_relationships (id, asset_id, related_asset_id, relationship_type, status, notes, effective_from, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${asset.id}, ${related.id}, ${body.relationship_type}, 'ACTIVE', ${body.notes ?? null}, ${body.effective_from ?? now.slice(0, 10)}, false, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<AssetRelationshipRow>`SELECT * FROM asset_relationships WHERE id = ${id}`;
  return NextResponse.json(assetRelationshipOut(rows[0]), { status: 201 });
});
