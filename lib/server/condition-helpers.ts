import { ApiError } from "./http";
import { db } from "./db";
import type { MaintenanceRecommendationRow } from "./serializers";

export const RECOMMENDATION_TRANSITIONS: Record<string, Set<string>> = {
  PROPOSED: new Set(["REVIEWED", "REJECTED"]),
  REVIEWED: new Set(["APPROVED", "REJECTED"]),
};

export async function getRecommendationOr404(id: string): Promise<MaintenanceRecommendationRow> {
  const rows = await db.sql<MaintenanceRecommendationRow>`SELECT * FROM maintenance_recommendations WHERE id = ${id}`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Recommendation not found");
  return row;
}

export function assertRecommendationInScope(orgId: string | null, row: MaintenanceRecommendationRow) {
  if (orgId !== null && row.organization_id !== orgId) throw new ApiError(404, "NOT_FOUND", "Recommendation not found");
}

export function checkRecommendationTransition(currentStatus: string, newStatus: string): void {
  const allowed = RECOMMENDATION_TRANSITIONS[currentStatus] ?? new Set<string>();
  if (!allowed.has(newStatus)) {
    throw new ApiError(409, "INVALID_TRANSITION", `Cannot move recommendation from ${currentStatus} to ${newStatus}`);
  }
}
