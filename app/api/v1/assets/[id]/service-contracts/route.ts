import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { serviceContractOut, type ServiceContractRow } from "@/lib/server/serializers";
import { getAssetOr404, assertAssetInScope } from "@/lib/server/asset-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "asset.read");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(user), asset);
  const rows = await db.sql<ServiceContractRow>`
    SELECT * FROM service_contracts WHERE asset_id = ${asset.id} ORDER BY end_date DESC
  `;
  return NextResponse.json(rows.map(serviceContractOut));
});

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "asset.write");
  const orgId = scopeOrgId(actor);
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(orgId, asset);

  const body = (await req.json()) as {
    provider?: string; contract_type?: string; start_date?: string; end_date?: string;
    coverage?: string; cost?: number; currency?: string;
  };
  if (!body.provider || !body.contract_type || !body.start_date || !body.end_date) {
    return errorResponse(400, "INVALID_BODY", "provider, contract_type, start_date and end_date are required");
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO service_contracts (id, asset_id, provider, contract_type, start_date, end_date, coverage, cost, currency, is_demo, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${asset.id}, ${body.provider}, ${body.contract_type}, ${body.start_date}, ${body.end_date}, ${body.coverage ?? null}, ${body.cost ?? null}, ${body.currency ?? "USD"}, false, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<ServiceContractRow>`SELECT * FROM service_contracts WHERE id = ${id}`;
  return NextResponse.json(serviceContractOut(rows[0]), { status: 201 });
});
