import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { assetOut } from "@/lib/server/serializers";
import { getAssetOr404, assertAssetInScope } from "@/lib/server/asset-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "asset.read");
  const row = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(user), row);
  return NextResponse.json(assetOut(row));
});

export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "asset.write");
  const row = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(actor), row);

  const body = (await req.json()) as {
    asset_name?: string;
    asset_category?: string;
    manufacturer?: string;
    model?: string;
    serial_number?: string;
    location?: string;
    status?: string;
    description?: string;
  };
  // criticality is intentionally NOT accepted here -- see the POST
  // handler in ../route.ts for the full rationale (deviation #5). It is
  // left out of this UPDATE entirely so it is never touched by a PATCH.
  const now = nowIso();
  await db.sql`
    UPDATE assets SET
      asset_name = COALESCE(${body.asset_name ?? null}, asset_name),
      asset_category = COALESCE(${body.asset_category ?? null}, asset_category),
      manufacturer = COALESCE(${body.manufacturer ?? null}, manufacturer),
      model = COALESCE(${body.model ?? null}, model),
      serial_number = COALESCE(${body.serial_number ?? null}, serial_number),
      location = COALESCE(${body.location ?? null}, location),
      status = COALESCE(${body.status ?? null}, status),
      description = COALESCE(${body.description ?? null}, description),
      updated_at = ${now},
      updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  return NextResponse.json(assetOut(await getAssetOr404(row.id)));
});

export const DELETE = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "asset.delete");
  const row = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(actor), row);

  const now = nowIso();
  await db.sql`UPDATE assets SET deleted_at = ${now}, status = 'RETIRED', updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.id}`;
  return new NextResponse(null, { status: 204 });
});
