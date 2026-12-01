import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";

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

export const POST = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "alert.read");
  const rows = await db.sql<AlertRow>`SELECT * FROM alerts WHERE id = ${params.id}`;
  const alert = rows[0];
  if (!alert) throw new ApiError(404, "NOT_FOUND", "Alert not found");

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
