import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { machineOut } from "@/lib/server/serializers";
import { getMachineOr404, assertMachineInScope } from "@/lib/server/diagnostics-helpers";

// Security fix (batch 17, tenant isolation audit): this GET had no
// organization check at all, unlike the sibling list route
// (GET /machines), which correctly scopes by organization_id. Any
// authenticated user holding machine.read could fetch any machine from
// any OTHER organization just by knowing/guessing its UUID. Fixed by
// reusing the same getMachineOr404/assertMachineInScope helpers already
// used correctly elsewhere (e.g. machines/[id]/events,
// machines/[id]/timeline).
export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "machine.read");
  const orgId = scopeOrgId(user);
  const m = await getMachineOr404(params.id);
  assertMachineInScope(orgId, m);
  return NextResponse.json(machineOut(m));
});
