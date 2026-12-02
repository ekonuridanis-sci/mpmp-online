import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { machineEventOut, type MachineEventRow } from "@/lib/server/serializers";
import { getMachineOr404, assertMachineInScope } from "@/lib/server/diagnostics-helpers";

// Newest first -- the raw event feed, off the same table as the timeline.
export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "diagnostic.read");
  const machine = await getMachineOr404(params.id);
  assertMachineInScope(scopeOrgId(user), machine);
  const url = new URL(req.url);
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 200) || 200, 2000);
  const rows = await db.sql<MachineEventRow>`
    SELECT * FROM machine_events WHERE machine_id = ${machine.id} ORDER BY occurred_at DESC LIMIT ${limit}
  `;
  return NextResponse.json(rows.map(machineEventOut));
});
