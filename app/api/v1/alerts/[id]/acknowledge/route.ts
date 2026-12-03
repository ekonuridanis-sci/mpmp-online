import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { getAlertOr404, assertAlertInScope } from "@/lib/server/diagnostics-helpers";

interface AlertRow {
  id: string;
  rule_id: string;
  machine_id: string;
  batch_id: string | null;
  kpi_code: string;
  severity: string;
  status: string;
  value: string | null;
  message: string | null;
  created_at: string;
}

// Security fix (batch 17): no org check at all on the alert lookup here
// -- any authenticated user holding alert.read could acknowledge an
// alert belonging to any OTHER organization just by knowing/guessing its
// UUID. The sibling GET /alerts list route correctly scopes via a
// machines join; alerts/[id]/investigations and alert-investigations/[id]
// already use getAlertOr404/assertAlertInScope for this exact purpose.
export const POST = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "alert.read");
  const orgId = scopeOrgId(user);
  const scopedAlert = await getAlertOr404(params.id);
  assertAlertInScope(orgId, scopedAlert);

  await db.sql`UPDATE alerts SET status = 'ACKNOWLEDGED', acknowledged_by = ${user.id}, updated_at = now() WHERE id = ${params.id}`;
  const updated = await db.sql<AlertRow>`SELECT * FROM alerts WHERE id = ${params.id}`;
  const a = updated[0];
  return NextResponse.json({
    id: a.id,
    rule_id: a.rule_id,
    rule_name: null,
    machine_id: a.machine_id,
    machine_code: null,
    batch_id: a.batch_id,
    kpi_code: a.kpi_code,
    severity: a.severity,
    status: a.status,
    value: a.value !== null ? parseFloat(a.value) : null,
    message: a.message,
    raised_at: a.created_at,
  });
});
