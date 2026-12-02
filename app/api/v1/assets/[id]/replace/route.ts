import { NextResponse } from "next/server";
import { db, nowIso, newId } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { assetOut, type AssetRow } from "@/lib/server/serializers";
import { getAssetOr404, assertAssetInScope } from "@/lib/server/asset-helpers";
import { writeAuditLog } from "@/lib/server/audit";

// Records a REPLACES relationship (new asset REPLACES old asset) and
// retires the old asset -- but never mutates or deletes the old asset's
// own history (specifications, documents, warranties, costs, maintenance/
// failure/condition records all stay exactly as they were, just hanging
// off a now-RETIRED asset). This is one of only two actions in this batch
// that write to the generic audit_logs table (deviation #7: no dedicated
// asset_change_history table).
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "asset.write");
  const orgId = scopeOrgId(actor);
  const oldAsset = await getAssetOr404(params.id);
  assertAssetInScope(orgId, oldAsset);

  const body = (await req.json()) as { new_asset_id?: string; notes?: string };
  if (!body.new_asset_id) return errorResponse(400, "INVALID_BODY", "new_asset_id is required");
  if (body.new_asset_id === oldAsset.id) return errorResponse(400, "INVALID_BODY", "An asset cannot replace itself");
  const newAsset = await getAssetOr404(body.new_asset_id);
  assertAssetInScope(orgId, newAsset);

  const now = nowIso();
  const relId = newId();
  await db.sql`
    INSERT INTO asset_relationships (id, asset_id, related_asset_id, relationship_type, status, notes, effective_from, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${relId}, ${newAsset.id}, ${oldAsset.id}, 'REPLACES', 'ACTIVE', ${body.notes ?? null}, ${now.slice(0, 10)}, false, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  await db.sql`UPDATE assets SET status = 'RETIRED', updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${oldAsset.id}`;

  await writeAuditLog({
    actorUserId: actor.id,
    organizationId: orgId,
    action: "ASSET_REPLACE",
    entityType: "asset",
    entityId: oldAsset.id,
    oldValue: { status: oldAsset.status },
    newValue: { status: "RETIRED", replaced_by: newAsset.id },
    reason: body.notes ?? null,
  });

  const refreshed = await db.sql<AssetRow>`SELECT * FROM assets WHERE id = ${oldAsset.id}`;
  return NextResponse.json({ old_asset: assetOut(refreshed[0]), new_asset: assetOut(newAsset), relationship_id: relId });
});
