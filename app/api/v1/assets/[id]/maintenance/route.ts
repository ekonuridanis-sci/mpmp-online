import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { getAssetOr404, assertAssetInScope } from "@/lib/server/asset-helpers";

// Read-only history, routed through the asset's linked machine_id. Most
// COMPONENT/INSTRUMENT/SENSOR assets carry no machine_id, so this returns
// an explicit NOT_LINKED state rather than an empty or fabricated result
// (see asset-helpers / migration header for the same pattern on failure
// and condition history).
export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "asset.read");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(user), asset);

  if (!asset.machine_id) {
    return NextResponse.json({
      linked: false,
      reason: "NOT_LINKED",
      detail: "This asset has no linked machine, so there is no maintenance history to show.",
    });
  }

  const requests = await db.sql`
    SELECT * FROM maintenance_requests WHERE machine_id = ${asset.machine_id} ORDER BY created_at DESC
  `;
  const workOrders = await db.sql`
    SELECT * FROM work_orders WHERE machine_id = ${asset.machine_id} ORDER BY created_at DESC
  `;
  return NextResponse.json({ linked: true, requests, work_orders: workOrders });
});
