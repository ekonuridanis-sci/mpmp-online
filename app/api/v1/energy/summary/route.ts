import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "dashboard.read");
  const orgId = scopeOrgId(user);
  const machines = orgId
    ? await db.sql<{ id: string; code: string }>`SELECT id, code FROM machines WHERE organization_id = ${orgId}`
    : await db.sql<{ id: string; code: string }>`SELECT id, code FROM machines`;

  const rows: { machine_id: string; machine_code: string; fuel_energy_input_gj: number | null }[] = [];
  let totalGj = 0;
  for (const m of machines) {
    const r = await db.sql<{ value: string | null }>`
      SELECT value FROM calculation_results
      WHERE machine_id = ${m.id} AND kpi_code = 'BOILER_FUEL_ENERGY_INPUT' AND is_latest = true AND status = 'CALCULATED'
      ORDER BY created_at DESC LIMIT 1
    `;
    const value = r[0]?.value !== undefined && r[0]?.value !== null ? parseFloat(r[0].value) : null;
    if (value !== null) totalGj += value;
    rows.push({ machine_id: m.id, machine_code: m.code, fuel_energy_input_gj: value });
  }
  return NextResponse.json({ total_fuel_energy_input_gj: totalGj, machines: rows });
});
