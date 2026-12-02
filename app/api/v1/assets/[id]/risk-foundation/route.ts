import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { getAssetOr404, assertAssetInScope } from "@/lib/server/asset-helpers";

// Same faithful-port contract as health-profile (deviation #8): always
// null, always a documented reason, never a fabricated figure.
export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "asset.read");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(user), asset);
  return NextResponse.json({
    asset_id: asset.id,
    risk_score: null,
    risk_score_note:
      "No risk-scoring model exists for this asset type. This field is intentionally always null, matching the original platform's own design -- criticality, warranty, and calibration status are tracked individually instead of being rolled up into an unvalidated risk number.",
  });
});
