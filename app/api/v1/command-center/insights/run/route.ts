import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { generateInsights } from "@/lib/server/insight-helpers";

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "command_center.manage");
  const orgId = scopeOrgId(actor);
  if (!orgId) return errorResponse(400, "ORG_REQUIRED", "A Super Admin must run insight generation through an organization-scoped account.");

  const created = await generateInsights(orgId);
  return NextResponse.json({ new_insights: created });
});
