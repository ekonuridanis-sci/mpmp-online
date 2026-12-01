import { ApiError } from "./http";
import { db } from "./db";
import type { AssetRow } from "./serializers";

export async function getAssetOr404(id: string): Promise<AssetRow> {
  const rows = await db.sql<AssetRow>`SELECT * FROM assets WHERE id = ${id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Asset not found");
  return row;
}

export function assertAssetInScope(orgId: string | null, row: AssetRow) {
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Asset not found");
}
