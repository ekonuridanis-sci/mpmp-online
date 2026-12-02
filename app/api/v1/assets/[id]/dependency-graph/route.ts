import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { getAssetOr404, assertAssetInScope, dependencyGraph } from "@/lib/server/asset-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "asset.read");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(user), asset);
  const url = new URL(req.url);
  const maxDepth = Number(url.searchParams.get("max_depth") ?? "5");
  const graph = await dependencyGraph(asset.id, Number.isFinite(maxDepth) ? maxDepth : 5);
  return NextResponse.json(graph);
});
