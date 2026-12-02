import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { db } from "@/lib/server/db";
import type { MachineLite } from "@/lib/server/analytics-helpers";
import { computeMachineHealth, getHealthWeights } from "@/lib/server/command-center-helpers";

// Org-wide (or platform-wide for SUPER_ADMIN) rollup: average health
// score across scorable machines, and issue counts by status/severity/
// priority band. Computed fresh on every call, like /command-center/health.
export const GET = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "command_center.view");
  const orgId = scopeOrgId(actor);

  const machines = orgId
    ? await db.sql<MachineLite>`SELECT id, organization_id, machine_type_id, site_id, rated_capacity, code, name, is_demo FROM machines WHERE organization_id = ${orgId} AND deleted_at IS NULL`
    : await db.sql<MachineLite>`SELECT id, organization_id, machine_type_id, site_id, rated_capacity, code, name, is_demo FROM machines WHERE deleted_at IS NULL`;

  let scoredCount = 0;
  let scoreSum = 0;
  for (const machine of machines) {
    const weights = await getHealthWeights(machine.organization_id);
    const health = await computeMachineHealth(machine, weights);
    if (health.overall_score !== null) { scoredCount++; scoreSum += health.overall_score; }
  }
  const averageHealth = scoredCount > 0 ? Number((scoreSum / scoredCount).toFixed(2)) : null;

  const orgCond = orgId ? "WHERE organization_id = $1" : "";
  const orgParams = orgId ? [orgId] : [];
  const byStatus = (await db.sql.unsafe(`SELECT status, COUNT(*)::int AS count FROM operational_issues ${orgCond} GROUP BY status`, orgParams)) as unknown as { status: string; count: number }[];
  const bySeverity = (await db.sql.unsafe(`SELECT severity, COUNT(*)::int AS count FROM operational_issues ${orgCond} GROUP BY severity`, orgParams)) as unknown as { severity: string; count: number }[];
  const byPriorityCond = orgId ? "WHERE organization_id = $1 AND priority_band IS NOT NULL" : "WHERE priority_band IS NOT NULL";
  const byPriority = (await db.sql.unsafe(`SELECT priority_band, COUNT(*)::int AS count FROM operational_issues ${byPriorityCond} GROUP BY priority_band`, orgParams)) as unknown as { priority_band: string; count: number }[];

  const openAlertRows = orgId
    ? await db.sql<{ count: string }>`SELECT COUNT(*) AS count FROM alerts a JOIN machines m ON m.id = a.machine_id WHERE a.status IN ('OPEN', 'ACKNOWLEDGED') AND m.organization_id = ${orgId}`
    : await db.sql<{ count: string }>`SELECT COUNT(*) AS count FROM alerts WHERE status IN ('OPEN', 'ACKNOWLEDGED')`;

  return NextResponse.json({
    machine_count: machines.length,
    average_health_score: averageHealth,
    machines_scored: scoredCount,
    issues_by_status: byStatus,
    issues_by_severity: bySeverity,
    issues_by_priority_band: byPriority,
    open_alerts: Number(openAlertRows[0]?.count ?? 0),
  });
});
