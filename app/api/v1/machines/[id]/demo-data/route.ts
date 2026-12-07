// Demo data reset (batch 21) -- lets a demo/trial machine's measurement
// data be wiped and started over, now that the Data Import + Dashboard
// features make it easy to end up with a pile of duplicate/invalid trial
// batches (discovered live: a user re-uploading the same demo workbook
// several times, some of it with implausible numbers that the calculation
// engine correctly rejected, left BOILER-DEMO with 180+ batches and no
// supported way to clear them -- there was no DELETE route for measurement
// data anywhere in this codebase before this one).
//
// Hard safety gate: this ONLY ever operates on a machine whose own
// is_demo flag is true. There is no code path here that can touch a real
// (non-demo) machine's data, regardless of who calls this route or what
// id is passed -- the 400 below is not a formality, it is the actual
// safety boundary, since the rest of this route has no other check
// standing between "DELETE" and the organization's real operational data.
//
// Cascade order matters: child rows (alert_investigations, calculation
// results, measurements) are removed/unlinked before their parents
// (alerts, measurement_batches) to satisfy this schema's existing foreign
// keys -- see db/migrations for the full reference list this was built
// from: alerts/calculation_results/measurements.batch_id,
// analytics_scenarios.baseline_batch_id, maintenance_requests.alert_id,
// machine_events.alert_id, alert_investigations.alert_id (NOT NULL, so
// those rows are deleted outright rather than unlinked).
import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { scopedMachineOr404 } from "@/lib/server/analytics-helpers";

export const DELETE = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "measurement.delete");
  const orgId = scopeOrgId(actor);
  const machine = await scopedMachineOr404(params.id, orgId);

  if (!machine.is_demo) {
    return errorResponse(400, "NOT_DEMO_MACHINE", "This route only resets demo/trial machines -- refusing to touch a real machine's data.");
  }

  const machineId = machine.id;

  const [{ count: batchCount }] = await db.sql<{ count: string }>`
    SELECT count(*)::text AS count FROM measurement_batches WHERE machine_id = ${machineId}
  `;
  const [{ count: alertCount }] = await db.sql<{ count: string }>`
    SELECT count(*)::text AS count FROM alerts WHERE machine_id = ${machineId}
  `;

  // Alerts and their dependents first.
  await db.sql`
    DELETE FROM alert_investigations WHERE alert_id IN (SELECT id FROM alerts WHERE machine_id = ${machineId})
  `;
  await db.sql`
    UPDATE maintenance_requests SET alert_id = NULL WHERE alert_id IN (SELECT id FROM alerts WHERE machine_id = ${machineId})
  `;
  await db.sql`
    UPDATE machine_events SET alert_id = NULL WHERE alert_id IN (SELECT id FROM alerts WHERE machine_id = ${machineId})
  `;
  await db.sql`DELETE FROM alerts WHERE machine_id = ${machineId}`;

  // Batch-scoped data next.
  await db.sql`
    UPDATE historian_measurements SET source_measurement_id = NULL
    WHERE source_measurement_id IN (SELECT id FROM measurements WHERE batch_id IN (SELECT id FROM measurement_batches WHERE machine_id = ${machineId}))
  `;
  await db.sql`DELETE FROM calculation_results WHERE machine_id = ${machineId}`;
  await db.sql`
    UPDATE analytics_scenarios SET baseline_batch_id = NULL
    WHERE baseline_batch_id IN (SELECT id FROM measurement_batches WHERE machine_id = ${machineId})
  `;
  await db.sql`
    DELETE FROM measurements WHERE batch_id IN (SELECT id FROM measurement_batches WHERE machine_id = ${machineId})
  `;
  await db.sql`DELETE FROM measurement_batches WHERE machine_id = ${machineId}`;

  // Demo event timeline for this machine.
  await db.sql`DELETE FROM machine_events WHERE machine_id = ${machineId}`;

  return NextResponse.json({
    machine_id: machineId,
    deleted_batches: parseInt(batchCount, 10),
    deleted_alerts: parseInt(alertCount, 10),
  });
});
