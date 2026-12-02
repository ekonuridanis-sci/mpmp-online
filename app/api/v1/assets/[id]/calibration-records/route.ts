import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { calibrationRecordOut, type CalibrationRecordRow } from "@/lib/server/serializers";
import { getAssetOr404, assertAssetInScope, CALIBRATION_RESULTS } from "@/lib/server/asset-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "asset.read");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(user), asset);
  const rows = await db.sql<CalibrationRecordRow>`
    SELECT * FROM calibration_records WHERE asset_id = ${asset.id} ORDER BY calibration_date DESC
  `;
  return NextResponse.json(rows.map(calibrationRecordOut));
});

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "asset.write");
  const orgId = scopeOrgId(actor);
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(orgId, asset);

  const body = (await req.json()) as {
    calibrated_by?: string; calibration_date?: string; next_due_date?: string;
    result_status?: string; standard_used?: string; certificate_reference?: string; notes?: string;
  };
  if (!body.calibration_date || !body.result_status) {
    return errorResponse(400, "INVALID_BODY", "calibration_date and result_status are required");
  }
  if (!(CALIBRATION_RESULTS as readonly string[]).includes(body.result_status)) {
    return errorResponse(400, "INVALID_BODY", `result_status must be one of ${CALIBRATION_RESULTS.join(", ")}`);
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO calibration_records (id, asset_id, calibrated_by, calibration_date, next_due_date, result_status, standard_used, certificate_reference, notes, is_demo, created_at, created_by)
    VALUES (${id}, ${asset.id}, ${body.calibrated_by ?? null}, ${body.calibration_date}, ${body.next_due_date ?? null}, ${body.result_status}, ${body.standard_used ?? null}, ${body.certificate_reference ?? null}, ${body.notes ?? null}, false, ${now}, ${actor.id})
  `;
  const rows = await db.sql<CalibrationRecordRow>`SELECT * FROM calibration_records WHERE id = ${id}`;
  return NextResponse.json(calibrationRecordOut(rows[0]), { status: 201 });
});
