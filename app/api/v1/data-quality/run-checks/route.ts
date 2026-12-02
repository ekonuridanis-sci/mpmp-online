import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { runQualityChecks } from "@/lib/server/historian-helpers";
import { getMachineOr404, assertMachineInScope } from "@/lib/server/diagnostics-helpers";

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "historian.manage");
  const orgId = scopeOrgId(actor);
  const body = (await req.json().catch(() => ({}))) as { machine_id?: string; parameter_definition_id?: string; limit?: number };

  if (body.machine_id) {
    const machine = await getMachineOr404(body.machine_id);
    assertMachineInScope(orgId, machine);
  }

  const result = await runQualityChecks(orgId, body.machine_id ?? null, body.parameter_definition_id ?? null, Math.min(body.limit ?? 500, 2000));
  return NextResponse.json(result);
});
