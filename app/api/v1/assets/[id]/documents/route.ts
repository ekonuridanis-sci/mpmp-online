import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { assetDocumentOut, type AssetDocumentRow } from "@/lib/server/serializers";
import { getAssetOr404, assertAssetInScope } from "@/lib/server/asset-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "asset.read");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(user), asset);
  const rows = await db.sql<AssetDocumentRow>`SELECT * FROM asset_documents WHERE asset_id = ${asset.id} ORDER BY created_at DESC`;
  return NextResponse.json(rows.map(assetDocumentOut));
});

// Metadata reference only (see the migration's deviation notes): no real
// file upload/storage backend exists in this ported platform, so a
// document here is a title + a reference_url pointing at wherever the
// actual file lives, not a checksummed, stored upload.
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "asset.write");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(actor), asset);

  const body = (await req.json()) as {
    document_type?: string;
    title?: string;
    description?: string;
    reference_url?: string;
    effective_date?: string;
    expiry_date?: string;
  };
  if (!body.document_type || !body.title) {
    return errorResponse(400, "INVALID_BODY", "document_type and title are required");
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO asset_documents (id, asset_id, document_type, title, description, reference_url, effective_date, expiry_date, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${asset.id}, ${body.document_type}, ${body.title}, ${body.description ?? null}, ${body.reference_url ?? null}, ${body.effective_date ?? null}, ${body.expiry_date ?? null}, false, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<AssetDocumentRow>`SELECT * FROM asset_documents WHERE id = ${id}`;
  return NextResponse.json(assetDocumentOut(rows[0]), { status: 201 });
});
