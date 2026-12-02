import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { assetOut, type AssetRow } from "@/lib/server/serializers";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "asset.read");
  const orgId = scopeOrgId(user);
  const url = new URL(req.url);
  const parentAssetId = url.searchParams.get("parent_asset_id");

  let rows: AssetRow[];
  if (orgId && parentAssetId) {
    rows = await db.sql<AssetRow>`SELECT * FROM assets WHERE organization_id = ${orgId} AND parent_asset_id = ${parentAssetId} AND deleted_at IS NULL ORDER BY asset_name`;
  } else if (orgId) {
    rows = await db.sql<AssetRow>`SELECT * FROM assets WHERE organization_id = ${orgId} AND deleted_at IS NULL ORDER BY asset_name`;
  } else if (parentAssetId) {
    rows = await db.sql<AssetRow>`SELECT * FROM assets WHERE parent_asset_id = ${parentAssetId} AND deleted_at IS NULL ORDER BY asset_name`;
  } else {
    rows = await db.sql<AssetRow>`SELECT * FROM assets WHERE deleted_at IS NULL ORDER BY asset_name`;
  }
  return NextResponse.json(rows.map(assetOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "asset.write");
  const body = (await req.json()) as {
    asset_code?: string;
    asset_name?: string;
    asset_type?: string;
    organization_id?: string;
    site_id?: string;
    area_id?: string;
    parent_asset_id?: string;
    machine_id?: string;
    asset_category?: string;
    manufacturer?: string;
    model?: string;
    serial_number?: string;
    year_manufactured?: number;
    installation_date?: string;
    commissioning_date?: string;
    location?: string;
    status?: string;
    description?: string;
  };
  if (!body.asset_code || !body.asset_name || !body.asset_type) {
    return errorResponse(400, "INVALID_BODY", "asset_code, asset_name and asset_type are required");
  }
  // criticality is intentionally NOT accepted here -- it can only ever be
  // set by POSTing an asset_criticality_assessments row (see
  // /assets/[id]/criticality), matching the original's "criticality
  // starts null, only an explicit assessment ever sets it" discipline
  // (migration header deviation #5). A new asset is always created with
  // criticality = null.

  const isSuperAdmin = actor.roles.includes("SUPER_ADMIN");
  const orgId = scopeOrgId(actor);
  let organizationId: string;
  if (isSuperAdmin) {
    if (!body.organization_id) return errorResponse(400, "INVALID_BODY", "organization_id is required");
    organizationId = body.organization_id;
  } else {
    if (body.organization_id && body.organization_id !== orgId) {
      throw new ApiError(403, "FORBIDDEN", "Cannot create an asset outside your own organization");
    }
    organizationId = orgId as string;
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO assets (
      id, organization_id, site_id, area_id, parent_asset_id, machine_id,
      asset_code, asset_name, asset_type, asset_category, manufacturer, model, serial_number,
      year_manufactured, installation_date, commissioning_date, location, status, criticality, description,
      is_demo, created_at, updated_at, created_by, updated_by
    ) VALUES (
      ${id}, ${organizationId}, ${body.site_id ?? null}, ${body.area_id ?? null}, ${body.parent_asset_id ?? null}, ${body.machine_id ?? null},
      ${body.asset_code}, ${body.asset_name}, ${body.asset_type}, ${body.asset_category ?? null}, ${body.manufacturer ?? null}, ${body.model ?? null}, ${body.serial_number ?? null},
      ${body.year_manufactured ?? null}, ${body.installation_date ?? null}, ${body.commissioning_date ?? null}, ${body.location ?? null}, ${body.status ?? "UNKNOWN"}, NULL, ${body.description ?? null},
      false, ${now}, ${now}, ${actor.id}, ${actor.id}
    )
  `;
  const rows = await db.sql<AssetRow>`SELECT * FROM assets WHERE id = ${id}`;
  return NextResponse.json(assetOut(rows[0]), { status: 201 });
});
