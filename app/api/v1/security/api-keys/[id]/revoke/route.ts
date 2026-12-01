import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { apiKeyOut, type ApiKeyRow } from "@/lib/server/api-keys";

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "security.api.manage");
  const orgId = scopeOrgId(actor);

  const rows = await db.sql<ApiKeyRow & { organization_id: string }>`
    SELECT k.*, c.organization_id FROM api_keys k
    JOIN api_clients c ON c.id = k.api_client_id
    WHERE k.id = ${params.id}
  `;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "API key not found");
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "API key not found");

  const now = nowIso();
  await db.sql`UPDATE api_keys SET revoked_at = ${now}, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.id}`;
  const updated = await db.sql<ApiKeyRow>`SELECT * FROM api_keys WHERE id = ${row.id}`;
  return NextResponse.json(apiKeyOut(updated[0]));
});
