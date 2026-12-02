import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { getAssetOr404, assertAssetInScope } from "@/lib/server/asset-helpers";

interface FailureRow {
  id: string;
  machine_id: string;
  failure_code_id: string;
  detected_at: string;
  severity: string;
  description: string | null;
  work_order_id: string | null;
  code: string;
  category: string;
}

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "asset.read");
  const asset = await getAssetOr404(params.id);
  assertAssetInScope(scopeOrgId(user), asset);

  if (!asset.machine_id) {
    return NextResponse.json({
      linked: false,
      reason: "NOT_LINKED",
      detail: "This asset has no linked machine, so there is no failure history to show.",
    });
  }

  const rows = await db.sql<FailureRow>`
    SELECT fe.id, fe.machine_id, fe.failure_code_id, fe.detected_at, fe.severity, fe.description, fe.work_order_id,
           fc.code, fc.category
    FROM failure_events fe
    JOIN failure_codes fc ON fc.id = fe.failure_code_id
    WHERE fe.machine_id = ${asset.machine_id}
    ORDER BY fe.detected_at DESC
  `;
  // "Suspected Cause: " prefix matches the original's own epistemic-
  // honesty labeling -- a failure code's category is a classification
  // applied after the fact, never an inferred root cause.
  const events = rows.map((r) => ({ ...r, cause_label: `Suspected Cause: ${r.category}` }));
  return NextResponse.json({ linked: true, events });
});
