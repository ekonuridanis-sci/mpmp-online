import { ApiError } from "./http";
import { db } from "./db";
import type { DataSourceRow, DataTagRow } from "./serializers";

export async function getDataSourceOr404(id: string): Promise<DataSourceRow> {
  const rows = await db.sql<DataSourceRow>`SELECT * FROM data_sources WHERE id = ${id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Data source not found");
  return row;
}

export function assertDataSourceInScope(orgId: string | null, row: DataSourceRow) {
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Data source not found");
}

// A data tag's scope is determined through its parent data source's
// organization_id (data_tags carries no organization_id column of its own).
export async function getDataTagOr404(id: string): Promise<DataTagRow> {
  const rows = await db.sql<DataTagRow>`SELECT * FROM data_tags WHERE id = ${id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Data tag not found");
  return row;
}

export async function assertDataTagInScope(orgId: string | null, row: DataTagRow) {
  if (orgId === null) return;
  const source = await getDataSourceOr404(row.data_source_id);
  if (source.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Data tag not found");
}
