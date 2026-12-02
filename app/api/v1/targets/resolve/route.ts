import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { performanceTargetOut } from "@/lib/server/serializers";
import { scopedMachineOr404 } from "@/lib/server/analytics-helpers";
import { resolveTarget } from "@/lib/server/targets-helpers";

// Resolves the most-specific-first target for a machine+KPI, as of a given
// date (default today) -- the same resolution the KPI status card uses,
// exposed on its own for a caller that only needs to know which target
// applies and where it came from.
export const GET = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "machine.read");
  const orgId = scopeOrgId(actor);
  const url = new URL(req.url);
  const machineId = url.searchParams.get("machine_id");
  const definitionCode = url.searchParams.get("definition_code");
  const asOf = url.searchParams.get("as_of") ?? new Date().toISOString().slice(0, 10);
  if (!machineId || !definitionCode) return errorResponse(400, "INVALID_BODY", "machine_id and definition_code are required");

  const machine = await scopedMachineOr404(machineId, orgId);
  const resolved = await resolveTarget(machine, definitionCode, asOf);
  if (!resolved) {
    return NextResponse.json({ found: false, message: "No target configured." });
  }
  return NextResponse.json({ found: true, target: performanceTargetOut(resolved.row), note: resolved.note });
});
