import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";

export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "alert.read");
  const orgId = scopeOrgId(user);

  const rows = orgId
    ? await db.sql<{ severity: string }>`
        SELECT a.severity FROM alerts a JOIN machines m ON m.id = a.machine_id
        WHERE a.status = 'OPEN' AND m.organization_id = ${orgId}
      `
    : await db.sql<{ severity: string }>`SELECT severity FROM alerts WHERE status = 'OPEN'`;

  return NextResponse.json({
    open_count: rows.length,
    critical_count: rows.filter((r) => r.severity === "CRITICAL").length,
    warning_count: rows.filter((r) => r.severity === "WARNING").length,
  });
});
