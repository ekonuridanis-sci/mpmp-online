import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { getAssetOr404, assertAssetInScope } from "@/lib/server/asset-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "asset.read");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(user), asset);

  if (!asset.machine_id) {
    return NextResponse.json({
      linked: false,
      reason: "NOT_LINKED",
      detail: "This asset has no linked machine, so there is no condition-monitoring history to show.",
    });
  }

  const results = await db.sql`
    SELECT dr.*, rule.code AS rule_code, rule.name AS rule_name, rule.potential_causes, rule.recommended_inspections
    FROM diagnostic_results dr
    JOIN diagnostic_rules rule ON rule.id = dr.diagnostic_rule_id
    WHERE dr.machine_id = ${asset.machine_id}
    ORDER BY dr.last_evaluated_at DESC
  `;
  return NextResponse.json({ linked: true, results });
});
