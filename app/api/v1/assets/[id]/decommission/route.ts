import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { assetOut, type AssetRow } from "@/lib/server/serializers";
import { getAssetOr404, assertAssetInScope, decommissionBlockers } from "@/lib/server/asset-helpers";
import { writeAuditLog } from "@/lib/server/audit";

// Requires the dedicated asset.decommission permission (the one new
// permission this batch adds -- deviation #3), distinct from the plain
// DELETE endpoint's soft-delete-to-RETIRED: decommission sets a separate
// terminal status (DECOMMISSIONED) and is blocked by open work, open
// requests, or dependent assets unless explicitly overridden.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "asset.decommission");
  const orgId = scopeOrgId(actor);
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(orgId, asset);

  const body = (await req.json().catch(() => ({}))) as { override?: boolean; reason?: string };
  const blockers = await decommissionBlockers(asset);
  if (blockers.length > 0 && !body.override) {
    return errorResponse(409, "DECOMMISSION_BLOCKED", "This asset has open dependencies. Pass override: true to proceed anyway.");
  }

  const now = nowIso();
  await db.sql`UPDATE assets SET status = 'DECOMMISSIONED', updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${asset.id}`;

  await writeAuditLog({
    actorUserId: actor.id,
    organizationId: orgId,
    action: "ASSET_DECOMMISSION",
    entityType: "asset",
    entityId: asset.id,
    oldValue: { status: asset.status },
    newValue: { status: "DECOMMISSIONED", overridden: !!body.override, blockers_at_time: blockers },
    reason: body.reason ?? null,
  });

  const rows = await db.sql<AssetRow>`SELECT * FROM assets WHERE id = ${asset.id}`;
  return NextResponse.json({ asset: assetOut(rows[0]), overridden_blockers: body.override ? blockers : [] });
});
