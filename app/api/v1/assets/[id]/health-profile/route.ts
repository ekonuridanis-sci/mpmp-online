import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { getAssetOr404, assertAssetInScope } from "@/lib/server/asset-helpers";

// Faithful 1:1 port of the original's own intentional design: no scoring
// engine exists there either, so this ALWAYS returns a null score with an
// explanatory note (deviation #8) -- this is not a cut corner, it mirrors
// upstream's own epistemic-honesty stance of not fabricating a number
// nothing actually computes.
export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "asset.read");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(user), asset);
  return NextResponse.json({
    asset_id: asset.id,
    health_score: null,
    health_score_note:
      "No health-scoring engine exists for this asset type. This field is intentionally always null, matching the original platform's own design -- it never fabricates a composite score from incomplete signals.",
  });
});
