import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";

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
  rule_name: string | null;
  machine_code: string | null;
}

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "alert.read");
  const orgId = scopeOrgId(user);
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const machineId = url.searchParams.get("machine_id");

  // waddler's sql tagged templates don't support dynamic composition, so the
  // filter combinations are branched explicitly (mirrors the other routes).
  let rows: AlertRow[];
  if (orgId && status && machineId) {
    rows = await db.sql<AlertRow>`
      SELECT a.*, ar.name AS rule_name, m.code AS machine_code
      FROM alerts a JOIN machines m ON m.id = a.machine_id LEFT JOIN alert_rules ar ON ar.id = a.rule_id
      WHERE m.organization_id = ${orgId} AND a.status = ${status} AND a.machine_id = ${machineId}
      ORDER BY a.created_at DESC
    `;
  } else if (orgId && status) {
    rows = await db.sql<AlertRow>`
      SELECT a.*, ar.name AS rule_name, m.code AS machine_code
      FROM alerts a JOIN machines m ON m.id = a.machine_id LEFT JOIN alert_rules ar ON ar.id = a.rule_id
      WHERE m.organization_id = ${orgId} AND a.status = ${status}
      ORDER BY a.created_at DESC
    `;
  } else if (orgId && machineId) {
    rows = await db.sql<AlertRow>`
      SELECT a.*, ar.name AS rule_name, m.code AS machine_code
      FROM alerts a JOIN machines m ON m.id = a.machine_id LEFT JOIN alert_rules ar ON ar.id = a.rule_id
      WHERE m.organization_id = ${orgId} AND a.machine_id = ${machineId}
      ORDER BY a.created_at DESC
    `;
  } else if (orgId) {
    rows = await db.sql<AlertRow>`
      SELECT a.*, ar.name AS rule_name, m.code AS machine_code
      FROM alerts a JOIN machines m ON m.id = a.machine_id LEFT JOIN alert_rules ar ON ar.id = a.rule_id
      WHERE m.organization_id = ${orgId}
      ORDER BY a.created_at DESC
    `;
  } else if (status && machineId) {
    rows = await db.sql<AlertRow>`
      SELECT a.*, ar.name AS rule_name, m.code AS machine_code
      FROM alerts a JOIN machines m ON m.id = a.machine_id LEFT JOIN alert_rules ar ON ar.id = a.rule_id
      WHERE a.status = ${status} AND a.machine_id = ${machineId}
      ORDER BY a.created_at DESC
    `;
  } else if (status) {
    rows = await db.sql<AlertRow>`
      SELECT a.*, ar.name AS rule_name, m.code AS machine_code
      FROM alerts a JOIN machines m ON m.id = a.machine_id LEFT JOIN alert_rules ar ON ar.id = a.rule_id
      WHERE a.status = ${status}
      ORDER BY a.created_at DESC
    `;
  } else if (machineId) {
    rows = await db.sql<AlertRow>`
      SELECT a.*, ar.name AS rule_name, m.code AS machine_code
      FROM alerts a JOIN machines m ON m.id = a.machine_id LEFT JOIN alert_rules ar ON ar.id = a.rule_id
      WHERE a.machine_id = ${machineId}
      ORDER BY a.created_at DESC
    `;
  } else {
    rows = await db.sql<AlertRow>`
      SELECT a.*, ar.name AS rule_name, m.code AS machine_code
      FROM alerts a JOIN machines m ON m.id = a.machine_id LEFT JOIN alert_rules ar ON ar.id = a.rule_id
      ORDER BY a.created_at DESC
    `;
  }
  return NextResponse.json(
    rows.map((a) => ({
      id: a.id,
      rule_id: a.rule_id,
      rule_name: a.rule_name,
      machine_id: a.machine_id,
      machine_code: a.machine_code,
      batch_id: a.batch_id,
      kpi_code: a.kpi_code,
      severity: a.severity,
      status: a.status,
      value: a.value !== null ? parseFloat(a.value) : null,
      message: a.message,
      raised_at: a.created_at,
    }))
  );
});
