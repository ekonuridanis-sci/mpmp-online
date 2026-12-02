import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { getHealthWeights, setHealthWeights } from "@/lib/server/command-center-helpers";

const COMPONENT_CODES = ["kpi_performance", "alerts", "diagnostics", "data_quality", "maintenance_backlog"];

// GET: the caller's organization's own weights, falling back to the
// global default when no org-specific override exists. PUT (SUPER_ADMIN
// only, no org) edits the global default; everyone else's PUT edits their
// own organization's override, created on first write.
export const GET = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "command_center.view");
  const orgId = scopeOrgId(actor);
  const weights = await getHealthWeights(orgId);
  return NextResponse.json({ organization_id: orgId, weights });
});

export const PUT = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "command_center.manage");
  const orgId = scopeOrgId(actor);
  const body = (await req.json()) as { weights?: Record<string, number> };
  if (!body.weights || typeof body.weights !== "object") {
    return errorResponse(400, "INVALID_BODY", "weights (an object of component_code -> number) is required");
  }
  for (const key of Object.keys(body.weights)) {
    if (!COMPONENT_CODES.includes(key)) {
      return errorResponse(400, "INVALID_BODY", `Unknown health component "${key}". Valid components: ${COMPONENT_CODES.join(", ")}`);
    }
    if (typeof body.weights[key] !== "number" || body.weights[key] < 0) {
      return errorResponse(400, "INVALID_BODY", `Weight for "${key}" must be a non-negative number`);
    }
  }
  // Merge into the existing weights rather than replacing wholesale, so a
  // PUT that only names one component doesn't silently zero the others.
  const current = await getHealthWeights(orgId);
  const merged = { ...current, ...body.weights };
  await setHealthWeights(orgId, merged, actor.id);
  return NextResponse.json({ organization_id: orgId, weights: merged });
});
