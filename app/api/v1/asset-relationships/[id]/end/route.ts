import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { assetRelationshipOut, type AssetRelationshipRow } from "@/lib/server/serializers";
import { getAssetRelationshipOr404, getAssetOr404, assertAssetInScope } from "@/lib/server/asset-helpers";

// A plain lifecycle transition -- flips status to ENDED on the SAME row,
// never a new version (the migration header's own distinction between
// "create + end" and the original's fuller "edit with versioning").
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "asset.write");
  const orgId = scopeOrgId(actor);
  const relationship = await getAssetRelationshipOr404(params.id);
  const asset = await getAssetOr404(relationship.asset_id);
  assertAssetInScope(orgId, asset);

  const now = nowIso();
  await db.sql`UPDATE asset_relationships SET status = 'ENDED', ended_at = ${now}, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${relationship.id}`;
  const rows = await db.sql<AssetRelationshipRow>`SELECT * FROM asset_relationships WHERE id = ${relationship.id}`;
  return NextResponse.json(assetRelationshipOut(rows[0]));
});
