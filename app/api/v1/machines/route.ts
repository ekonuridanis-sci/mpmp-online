import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { machineOut, type MachineRow } from "@/lib/server/serializers";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "machine.read");
  const orgId = scopeOrgId(user);
  const rows = orgId
    ? await db.sql<MachineRow>`SELECT * FROM machines WHERE organization_id = ${orgId} ORDER BY code`
    : await db.sql<MachineRow>`SELECT * FROM machines ORDER BY code`;
  return NextResponse.json(rows.map(machineOut));
});
