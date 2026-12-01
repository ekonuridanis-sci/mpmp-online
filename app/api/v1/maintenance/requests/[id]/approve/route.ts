import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { reqOut, type MaintenanceRequestRow } from "@/lib/server/maintenance-helpers";

export const POST = withErrorHandling(async (req, { params }) => {
  await requirePermission(req, "maintenance.write");
  const rows = await db.sql<MaintenanceRequestRow>`SELECT * FROM maintenance_requests WHERE id = ${params.id}`;
  const r = rows[0];
  if (!r) throw new ApiError(404, "NOT_FOUND", "Request not found");
  if (r.status !== "SUBMITTED") {
    throw new ApiError(409, "INVALID_TRANSITION", `Cannot approve from ${r.status}`);
  }
  await db.sql`UPDATE maintenance_requests SET status = 'APPROVED', updated_at = now() WHERE id = ${params.id}`;
  const updated = await db.sql<MaintenanceRequestRow>`SELECT * FROM maintenance_requests WHERE id = ${params.id}`;
  return NextResponse.json(reqOut(updated[0]));
});
