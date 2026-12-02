import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { syncMeasurementsIntoHistorian } from "@/lib/server/historian-helpers";
import { getMachineOr404, assertMachineInScope } from "@/lib/server/diagnostics-helpers";

// The MEASUREMENT adapter: pulls every `measurements` row not yet in the
// historian (idempotent -- see uq_historian_source_measurement) into
// historian_measurements as UNDER_REVIEW. Unlike the original's own
// Phase A (which left this unwired until Phase B), this is wired from
// day one here -- see the migration header's deviation #4.
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "historian.manage");
  const orgId = scopeOrgId(actor);
  const body = (await req.json().catch(() => ({}))) as { machine_id?: string };

  if (body.machine_id) {
    const machine = await getMachineOr404(body.machine_id);
    assertMachineInScope(orgId, machine);
  }

  const synced = await syncMeasurementsIntoHistorian(orgId, body.machine_id ?? null);
  return NextResponse.json({ synced });
});
