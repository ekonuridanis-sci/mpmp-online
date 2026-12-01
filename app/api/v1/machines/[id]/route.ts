import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { machineOut, type MachineRow } from "@/lib/server/serializers";

export const GET = withErrorHandling(async (req, { params }) => {
  await requirePermission(req, "machine.read");
  const rows = await db.sql<MachineRow>`SELECT * FROM machines WHERE id = ${params.id}`;
  const m = rows[0];
  if (!m) throw new ApiError(404, "NOT_FOUND", "Machine not found");
  return NextResponse.json(machineOut(m));
});
