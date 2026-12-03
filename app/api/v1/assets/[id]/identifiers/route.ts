import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { assetIdentifierOut, type AssetIdentifierRow } from "@/lib/server/serializers";
import { getAssetOr404, assertAssetInScope, IDENTIFIER_TYPES } from "@/lib/server/asset-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "asset.read");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(user), asset);
  const rows = await db.sql<AssetIdentifierRow>`
    SELECT * FROM asset_identifiers WHERE asset_id = ${asset.id} ORDER BY created_at DESC
  `;
  return NextResponse.json(rows.map(assetIdentifierOut));
});

// NOTE: ASSET_CODE values are only unique per (identifier_type, value)
// among non-ASSET_CODE rows -- see the migration's partial unique index
// (uq_asset_identifiers_value), which reuses the original STEP13's own
// fix for a real multi-tenancy bug (two orgs reusing the same asset code).
// QR/BARCODE/RFID/SERIAL_NUMBER values stay globally unique.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "asset.write");
  const orgId = scopeOrgId(actor);
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(orgId, asset);

  const body = (await req.json()) as { identifier_type?: string; value?: string; is_primary?: boolean };
  if (!body.identifier_type || !body.value) {
    return errorResponse(400, "INVALID_BODY", "identifier_type and value are required");
  }
  if (!(IDENTIFIER_TYPES as readonly string[]).includes(body.identifier_type)) {
    return errorResponse(400, "INVALID_BODY", `identifier_type must be one of ${IDENTIFIER_TYPES.join(", ")}`);
  }

  const now = nowIso();
  if (body.is_primary) {
    await db.sql`UPDATE asset_identifiers SET is_primary = false WHERE asset_id = ${asset.id} AND identifier_type = ${body.identifier_type}`;
  }

  const id = newId();
  try {
    await db.sql`
      INSERT INTO asset_identifiers (id, asset_id, identifier_type, value, is_primary, is_demo, created_at, created_by)
      VALUES (${id}, ${asset.id}, ${body.identifier_type}, ${body.value}, ${!!body.is_primary}, false, ${now}, ${actor.id})
    `;
  } catch (err: unknown) {
    // lib/server/db.ts shims postgres.js's error (which carries `.code`
    // directly) back into a nested `.cause.code`, matching what the old
    // @netlify/database driver (waddler) produced. Checking both the
    // nested cause and the raw message text so a real uniqueness
    // violation surfaces as a clean 409 instead of a bare 500, regardless
    // of which shape actually comes through.
    const cause = err instanceof Error ? (err.cause as { message?: string; code?: string } | undefined) : undefined;
    const message = [err instanceof Error ? err.message : String(err), cause?.message ?? ""].join(" ");
    if (message.includes("uq_asset_identifiers_value") || cause?.code === "23505") {
      return errorResponse(409, "CONFLICT", `This ${body.identifier_type} value is already assigned to another asset`);
    }
    throw err;
  }

  const rows = await db.sql<AssetIdentifierRow>`SELECT * FROM asset_identifiers WHERE id = ${id}`;
  return NextResponse.json(assetIdentifierOut(rows[0]), { status: 201 });
});
