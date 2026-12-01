import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { apiKeyOut, type ApiClientRow, type ApiKeyRow } from "@/lib/server/api-keys";

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "security.api.manage");
  const orgId = scopeOrgId(user);
  const clients = await db.sql<ApiClientRow>`SELECT * FROM api_clients WHERE id = ${params.id} AND deleted_at IS NULL`;
  const client = clients[0];
  if (!client) throw new ApiError(404, "NOT_FOUND", "API client not found");
  if (orgId !== null && client.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "API client not found");

  const rows = await db.sql<ApiKeyRow>`SELECT * FROM api_keys WHERE api_client_id = ${client.id} ORDER BY created_at DESC`;
  return NextResponse.json(rows.map(apiKeyOut));
});
