import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { apiKeyOut, generateApiKey, hashApiKey, keyPrefixOf, type ApiKeyRow } from "@/lib/server/api-keys";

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

  const rawKey = generateApiKey();
  const newId_ = newId();
  await db.sql`
    INSERT INTO api_keys (id, api_client_id, key_prefix, key_hash, scopes, expires_at, rate_limit_override, allowed_ip_ranges, created_at, updated_at, created_by, updated_by)
    VALUES (${newId_}, ${row.api_client_id}, ${keyPrefixOf(rawKey)}, ${hashApiKey(rawKey)}, ${JSON.stringify(row.scopes ?? [])}, ${row.expires_at}, ${row.rate_limit_override}, ${row.allowed_ip_ranges ? JSON.stringify(row.allowed_ip_ranges) : null}, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const created = await db.sql<ApiKeyRow>`SELECT * FROM api_keys WHERE id = ${newId_}`;
  return NextResponse.json({ ...apiKeyOut(created[0]), api_key: rawKey }, { status: 201 });
});
