import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { assetCriticalityAssessmentOut, type AssetCriticalityAssessmentRow } from "@/lib/server/serializers";
import { getAssetOr404, assertAssetInScope } from "@/lib/server/asset-helpers";

const CRITICALITY_LEVELS = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;

// GET returns the full assessment history, most recent first -- the
// current criticality is simply history[0] (also cached onto assets.
// criticality for cheap display elsewhere, e.g. the register table).
export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "asset.read");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(user), asset);
  const rows = await db.sql<AssetCriticalityAssessmentRow>`
    SELECT * FROM asset_criticality_assessments WHERE asset_id = ${asset.id} ORDER BY assessed_at DESC
  `;
  return NextResponse.json(rows.map(assetCriticalityAssessmentOut));
});

// The ONLY way assets.criticality is ever set now -- see the migration
// header's deviation #5 (gap closure from the prior batch).
export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "asset.write");
  const orgId = scopeOrgId(actor);
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(orgId, asset);

  const body = (await req.json()) as { criticality_level?: string; score?: number; criteria?: string };
  if (!body.criticality_level || !body.criteria) {
    return errorResponse(400, "INVALID_BODY", "criticality_level and criteria are required");
  }
  if (!(CRITICALITY_LEVELS as readonly string[]).includes(body.criticality_level)) {
    return errorResponse(400, "INVALID_BODY", `criticality_level must be one of ${CRITICALITY_LEVELS.join(", ")}`);
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO asset_criticality_assessments (id, asset_id, criticality_level, score, criteria, assessed_by, assessed_at, is_demo, created_at, created_by)
    VALUES (${id}, ${asset.id}, ${body.criticality_level}, ${body.score ?? null}, ${body.criteria}, ${actor.id}, ${now}, false, ${now}, ${actor.id})
  `;
  await db.sql`UPDATE assets SET criticality = ${body.criticality_level}, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${asset.id}`;

  const rows = await db.sql<AssetCriticalityAssessmentRow>`SELECT * FROM asset_criticality_assessments WHERE id = ${id}`;
  return NextResponse.json(assetCriticalityAssessmentOut(rows[0]), { status: 201 });
});
