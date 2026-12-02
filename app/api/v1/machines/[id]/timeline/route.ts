import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { machineEventOut, type MachineEventRow } from "@/lib/server/serializers";
import { getMachineOr404, assertMachineInScope } from "@/lib/server/diagnostics-helpers";

const TIMELINE_ROW_CAP = 2000;

// Oldest first, capped -- matches the original's machine_event_service.
export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "diagnostic.read");
  const machine = await getMachineOr404(params.id);
  assertMachineInScope(scopeOrgId(user), machine);
  const rows = await db.sql<MachineEventRow>`
    SELECT * FROM machine_events WHERE machine_id = ${machine.id} ORDER BY occurred_at ASC LIMIT ${TIMELINE_ROW_CAP}
  `;
  return NextResponse.json(rows.map(machineEventOut));
});
