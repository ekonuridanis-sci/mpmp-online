import { ApiError } from "./http";
import { db } from "./db";
import type { AssetRow, AssetRelationshipRow } from "./serializers";

export async function getAssetOr404(id: string): Promise<AssetRow> {
  const rows = await db.sql<AssetRow>`SELECT * FROM assets WHERE id = ${id} AND deleted_at IS NULL`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Asset not found");
  return row;
}

export function assertAssetInScope(orgId: string | null, row: AssetRow) {
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Asset not found");
}

// --- Asset Management extensions (batch 10) ---

export const RELATIONSHIP_TYPES = ["PART_OF", "DEPENDS_ON", "REPLACES"] as const;
export const IDENTIFIER_TYPES = ["ASSET_CODE", "QR", "BARCODE", "RFID", "SERIAL_NUMBER"] as const;
export const LIFECYCLE_EVENT_TYPES = ["COMMISSIONING", "RELOCATION", "MODIFICATION", "REPLACEMENT", "DECOMMISSIONING", "DISPOSAL", "OTHER"] as const;
export const CALIBRATION_RESULTS = ["PASS", "FAIL", "ADJUSTED"] as const;

export async function getAssetRelationshipOr404(id: string): Promise<AssetRelationshipRow> {
  const rows = await db.sql<AssetRelationshipRow>`SELECT * FROM asset_relationships WHERE id = ${id}`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Relationship not found");
  return row;
}

export interface GraphNode {
  id: string;
  asset_code: string;
  asset_name: string;
  asset_type: string;
}
export interface GraphEdge {
  id: string;
  asset_id: string;
  related_asset_id: string;
  relationship_type: string;
}
export interface DependencyGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  note: string;
  truncated: boolean;
}

const DEPENDENCY_GRAPH_NOTE = "This graph shows real, explicitly-recorded relationships only -- it never infers or implies that one asset caused or affected another.";

// Iterative BFS walk over asset_relationships, both directions (an asset
// can be the "asset_id" or the "related_asset_id" side of an edge) --
// bounded by maxDepth (default 5, capped at 10), same discipline as the
// original's own dependency_graph() (never a materialized path; §5/§10 of
// the migration header).
export async function dependencyGraph(assetId: string, maxDepth: number): Promise<DependencyGraph> {
  const depth = Math.min(Math.max(maxDepth, 1), 10);
  const nodeIds = new Set<string>([assetId]);
  const edges: GraphEdge[] = [];
  const edgeIds = new Set<string>();
  let frontier = [assetId];
  let truncated = false;

  for (let d = 0; d < depth && frontier.length > 0; d++) {
    const rows = await db.sql<AssetRelationshipRow>`
      SELECT * FROM asset_relationships WHERE status = 'ACTIVE' AND (asset_id = ANY(${frontier}) OR related_asset_id = ANY(${frontier}))
    `;
    const nextFrontier: string[] = [];
    for (const r of rows) {
      if (!edgeIds.has(r.id)) {
        edgeIds.add(r.id);
        edges.push({ id: r.id, asset_id: r.asset_id, related_asset_id: r.related_asset_id, relationship_type: r.relationship_type });
      }
      for (const candidate of [r.asset_id, r.related_asset_id]) {
        if (!nodeIds.has(candidate)) {
          nodeIds.add(candidate);
          nextFrontier.push(candidate);
        }
      }
    }
    if (d === depth - 1 && nextFrontier.length > 0) truncated = true;
    frontier = nextFrontier;
  }

  const nodeRows = nodeIds.size > 0
    ? await db.sql<GraphNode>`SELECT id, asset_code, asset_name, asset_type FROM assets WHERE id = ANY(${Array.from(nodeIds)})`
    : [];
  return { nodes: nodeRows, edges, note: DEPENDENCY_GRAPH_NOTE, truncated };
}

export interface BomLine {
  spare_part_id: string;
  part_number: string;
  name: string;
  quantity_required: number;
  via_asset_id: string;
  via_asset_name: string;
}

// Walks PART_OF relationships recursively (this asset and every
// descendant reachable by "related_asset_id PART_OF asset_id" edges, i.e.
// components of this asset, components of those, and so on, bounded the
// same way as dependencyGraph), collecting every asset_spare_parts link
// found along the way. No separate BOM table exists (deviation #1 of the
// prior batch, carried forward: "no separate BOM table -- asset_
// relationships (PART_OF) + asset_spare_parts together").
export async function billOfMaterials(assetId: string, maxDepth: number): Promise<{ lines: BomLine[]; truncated: boolean }> {
  const depth = Math.min(Math.max(maxDepth, 1), 10);
  const assetIds = new Set<string>([assetId]);
  let frontier = [assetId];
  let truncated = false;

  for (let d = 0; d < depth && frontier.length > 0; d++) {
    const rows = await db.sql<{ asset_id: string }>`
      SELECT asset_id FROM asset_relationships WHERE status = 'ACTIVE' AND relationship_type = 'PART_OF' AND related_asset_id = ANY(${frontier})
    `;
    const nextFrontier: string[] = [];
    for (const r of rows) {
      if (!assetIds.has(r.asset_id)) {
        assetIds.add(r.asset_id);
        nextFrontier.push(r.asset_id);
      }
    }
    if (d === depth - 1 && nextFrontier.length > 0) truncated = true;
    frontier = nextFrontier;
  }

  const lines = await db.sql<BomLine>`
    SELECT asp.spare_part_id, sp.part_number, sp.name, asp.quantity_required, a.id AS via_asset_id, a.asset_name AS via_asset_name
    FROM asset_spare_parts asp
    JOIN spare_parts sp ON sp.id = asp.spare_part_id
    JOIN assets a ON a.id = asp.asset_id
    WHERE asp.asset_id = ANY(${Array.from(assetIds)})
    ORDER BY sp.part_number
  `;
  return { lines: lines.map((l) => ({ ...l, quantity_required: Number(l.quantity_required) })), truncated };
}

export interface DecommissionBlocker {
  type: "OPEN_WORK_ORDER" | "OPEN_MAINTENANCE_REQUEST" | "DEPENDENT_ASSET";
  message: string;
  reference_id: string;
}

// Checks the three blocker categories this schema can actually support
// (deviation #10) -- never silently allows a decommission that would
// orphan open work, an open request, or a dependent asset.
export async function decommissionBlockers(asset: AssetRow): Promise<DecommissionBlocker[]> {
  const blockers: DecommissionBlocker[] = [];

  if (asset.machine_id) {
    const openWorkOrders = await db.sql<{ id: string; title: string }>`
      SELECT id, title FROM work_orders WHERE machine_id = ${asset.machine_id} AND status NOT IN ('COMPLETED', 'CLOSED')
    `;
    for (const wo of openWorkOrders) {
      blockers.push({ type: "OPEN_WORK_ORDER", message: `Open work order: ${wo.title}`, reference_id: wo.id });
    }
    const openRequests = await db.sql<{ id: string; problem_description: string }>`
      SELECT id, problem_description FROM maintenance_requests WHERE machine_id = ${asset.machine_id} AND status != 'CONVERTED'
    `;
    for (const mr of openRequests) {
      blockers.push({ type: "OPEN_MAINTENANCE_REQUEST", message: `Open maintenance request: ${mr.problem_description}`, reference_id: mr.id });
    }
  }

  const dependents = await db.sql<{ id: string; asset_name: string; via: string }>`
    SELECT id, asset_name, 'PARENT' AS via FROM assets WHERE parent_asset_id = ${asset.id} AND deleted_at IS NULL
    UNION ALL
    SELECT a.id, a.asset_name, 'DEPENDS_ON' AS via FROM asset_relationships r JOIN assets a ON a.id = r.asset_id
      WHERE r.related_asset_id = ${asset.id} AND r.relationship_type = 'DEPENDS_ON' AND r.status = 'ACTIVE'
  `;
  for (const d of dependents) {
    blockers.push({ type: "DEPENDENT_ASSET", message: `${d.asset_name} depends on this asset (${d.via === "PARENT" ? "child asset" : "DEPENDS_ON relationship"})`, reference_id: d.id });
  }

  return blockers;
}
