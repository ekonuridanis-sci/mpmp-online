import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { assetLifecycleEventOut, type AssetLifecycleEventRow } from "@/lib/server/serializers";
import { getAssetOr404, assertAssetInScope, LIFECYCLE_EVENT_TYPES } from "@/lib/server/asset-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "asset.read");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(user), asset);
  const rows = await db.sql<AssetLifecycleEventRow>`
    SELECT * FROM asset_lifecycle_events WHERE asset_id = ${asset.id} ORDER BY event_date DESC
  `;
  return NextResponse.json(rows.map(assetLifecycleEventOut));
});

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "asset.write");
  const orgId = scopeOrgId(actor);
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(orgId, asset);

  const body = (await req.json()) as {
    event_type?: string; event_date?: string; description?: string;
    performed_by?: string; related_work_order_id?: string;
  };
  if (!body.event_type || !body.event_date) {
    return errorResponse(400, "INVALID_BODY", "event_type and event_date are required");
  }
  if (!(LIFECYCLE_EVENT_TYPES as readonly string[]).includes(body.event_type)) {
    return errorResponse(400, "INVALID_BODY", `event_type must be one of ${LIFECYCLE_EVENT_TYPES.join(", ")}`);
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO asset_lifecycle_events (id, asset_id, event_type, event_date, description, performed_by, related_work_order_id, is_demo, created_at, created_by)
    VALUES (${id}, ${asset.id}, ${body.event_type}, ${body.event_date}, ${body.description ?? null}, ${body.performed_by ?? null}, ${body.related_work_order_id ?? null}, false, ${now}, ${actor.id})
  `;
  const rows = await db.sql<AssetLifecycleEventRow>`SELECT * FROM asset_lifecycle_events WHERE id = ${id}`;
  return NextResponse.json(assetLifecycleEventOut(rows[0]), { status: 201 });
});
