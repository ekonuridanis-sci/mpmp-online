import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { syncOperationalIssues } from "@/lib/server/command-center-helpers";
import { getMachineOr404, assertMachineInScope } from "@/lib/server/diagnostics-helpers";

// Opens one Operational Issue per open Alert / open Diagnostic Result /
// recent (90-day) Failure Event that doesn't already have one --
// idempotent, same pattern as batch 11's historian sync. See migration
// header #1 for why these 3 signals instead of the original's 3.
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "command_center.manage");
  const orgId = scopeOrgId(actor);
  const body = (await req.json().catch(() => ({}))) as { machine_id?: string };

  if (body.machine_id) {
    const machine = await getMachineOr404(body.machine_id);
    assertMachineInScope(orgId, machine);
  }

  const opened = await syncOperationalIssues(orgId, body.machine_id ?? null);
  return NextResponse.json({ opened });
});
