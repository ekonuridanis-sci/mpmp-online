import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { apiKeyOut, assertScopesGrantable, generateApiKey, hashApiKey, keyPrefixOf, type ApiClientRow, type ApiKeyRow } from "@/lib/server/api-keys";

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "security.api.manage");
  const body = (await req.json()) as {
    api_client_id?: string;
    scopes?: string[];
    expires_at?: string;
    rate_limit_override?: number;
    allowed_ip_ranges?: string[];
  };
  if (!body.api_client_id) {
    return errorResponse(400, "INVALID_BODY", "api_client_id is required");
  }

  const clients = await db.sql<ApiClientRow>`SELECT * FROM api_clients WHERE id = ${body.api_client_id} AND deleted_at IS NULL`;
  const client = clients[0];
  if (!client) throw new ApiError(404, "NOT_FOUND", "API client not found");
  const orgId = scopeOrgId(actor);
  if (orgId !== null && client.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "API client not found");

  assertScopesGrantable(actor, body.scopes ?? []);

  const rawKey = generateApiKey();
  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO api_keys (id, api_client_id, key_prefix, key_hash, scopes, expires_at, rate_limit_override, allowed_ip_ranges, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${client.id}, ${keyPrefixOf(rawKey)}, ${hashApiKey(rawKey)}, ${JSON.stringify(body.scopes ?? [])}, ${body.expires_at ?? null}, ${body.rate_limit_override ?? null}, ${body.allowed_ip_ranges ? JSON.stringify(body.allowed_ip_ranges) : null}, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<ApiKeyRow>`SELECT * FROM api_keys WHERE id = ${id}`;
  // The raw key is only ever shown here, once, at creation time -- it is
  // not recoverable afterwards since only its hash is stored.
  return NextResponse.json({ ...apiKeyOut(rows[0]), api_key: rawKey }, { status: 201 });
});
