import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "dashboard.read");
  const orgId = scopeOrgId(user);

  const machines = orgId
    ? await db.sql<{ id: string; code: string; name: string }>`SELECT id, code, name FROM machines WHERE organization_id = ${orgId}`
    : await db.sql<{ id: string; code: string; name: string }>`SELECT id, code, name FROM machines`;

  const machineIds = machines.map((m) => m.id);
  let avgEff: number | null = null;
  let batchCount = 0;

  if (machineIds.length > 0) {
    const effRows = await db.sql<{ value: string | null }>`
      SELECT value FROM calculation_results
      WHERE machine_id = ANY(${machineIds}) AND is_latest = true AND kpi_code = 'BOILER_DIRECT_EFFICIENCY'
    `;
    const values = effRows.map((r) => (r.value !== null ? parseFloat(r.value) : null)).filter((v): v is number => v !== null);
    avgEff = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null;

    const countRows = await db.sql<{ count: string }>`
      SELECT count(*)::text AS count FROM measurement_batches WHERE machine_id = ANY(${machineIds})
    `;
    batchCount = parseInt(countRows[0]?.count ?? "0", 10);
  }

  return NextResponse.json({
    machine_count: machines.length,
    batch_count: batchCount,
    average_boiler_efficiency_pct: avgEff,
    machines: machines.map((m) => ({ id: m.id, code: m.code, name: m.name })),
  });
});
