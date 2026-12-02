import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { getAssetOr404, assertAssetInScope, decommissionBlockers } from "@/lib/server/asset-helpers";

// A dry-run check the UI can call before showing the Decommission button
// as enabled -- never mutates anything.
export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "asset.read");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(user), asset);
  const blockers = await decommissionBlockers(asset);
  return NextResponse.json({ safe_to_decommission: blockers.length === 0, blockers });
});
