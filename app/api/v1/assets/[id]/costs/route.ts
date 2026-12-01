import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { assetCostOut, type AssetCostRow } from "@/lib/server/serializers";
import { getAssetOr404, assertAssetInScope } from "@/lib/server/asset-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "asset.read");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(user), asset);
  const rows = await db.sql<AssetCostRow>`SELECT * FROM asset_costs WHERE asset_id = ${asset.id} ORDER BY incurred_at DESC`;
  return NextResponse.json(rows.map(assetCostOut));
});

// Raw cost facts only -- no automatic total-cost-of-ownership rollup, same
// "nothing fabricated" discipline the original documents for this table.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "asset.write");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(actor), asset);

  const body = (await req.json()) as {
    cost_type?: string;
    description?: string;
    amount?: number;
    currency?: string;
    incurred_at?: string;
    related_work_order_id?: string;
  };
  if (!body.cost_type || body.amount === undefined || !body.incurred_at) {
    return errorResponse(400, "INVALID_BODY", "cost_type, amount and incurred_at are required");
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO asset_costs (id, asset_id, cost_type, description, amount, currency, incurred_at, related_work_order_id, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${asset.id}, ${body.cost_type}, ${body.description ?? null}, ${body.amount}, ${body.currency ?? "USD"}, ${body.incurred_at}, ${body.related_work_order_id ?? null}, false, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<AssetCostRow>`SELECT * FROM asset_costs WHERE id = ${id}`;
  return NextResponse.json(assetCostOut(rows[0]), { status: 201 });
});
