import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { db } from "@/lib/server/db";
import type { MachineLite } from "@/lib/server/analytics-helpers";
import { computeMachineHealth, getHealthWeights } from "@/lib/server/command-center-helpers";

// Computed fresh on every call for every in-scope machine (or one, when
// machine_id is given) -- never persisted. See migration header #4.
export const GET = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "command_center.view");
  const orgId = scopeOrgId(actor);
  const url = new URL(req.url);
  const machineId = url.searchParams.get("machine_id");

  const machines = machineId
    ? await db.sql<MachineLite>`SELECT id, organization_id, machine_type_id, site_id, rated_capacity, code, name, is_demo FROM machines WHERE id = ${machineId} AND deleted_at IS NULL`
    : orgId
      ? await db.sql<MachineLite>`SELECT id, organization_id, machine_type_id, site_id, rated_capacity, code, name, is_demo FROM machines WHERE organization_id = ${orgId} AND deleted_at IS NULL ORDER BY code`
      : await db.sql<MachineLite>`SELECT id, organization_id, machine_type_id, site_id, rated_capacity, code, name, is_demo FROM machines WHERE deleted_at IS NULL ORDER BY code`;

  const inScope = machines.filter((m) => orgId === null || m.organization_id === orgId);
  const results = [];
  for (const machine of inScope) {
    const weights = await getHealthWeights(machine.organization_id);
    results.push(await computeMachineHealth(machine, weights));
  }
  return NextResponse.json(results);
});
