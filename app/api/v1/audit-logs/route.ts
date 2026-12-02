import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { auditLogOut, type AuditLogRow } from "@/lib/server/serializers";

// Append-only: no POST/PATCH/DELETE exists here or anywhere else for
// audit_logs, matching the original.
export const GET = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "audit.read");
  const orgId = scopeOrgId(user);
  const url = new URL(req.url);
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 200) || 200, 500);

  // Scoped approximately by actor's organization (same documented
  // limitation as the original: full entity-based scoping, e.g. site/
  // machine ownership, is not attempted here).
  const rows = orgId
    ? await db.sql<AuditLogRow>`
        SELECT al.* FROM audit_logs al
        LEFT JOIN users u ON u.id = al.actor_user_id
        WHERE u.organization_id = ${orgId} OR al.actor_user_id IS NULL
        ORDER BY al."timestamp" DESC
        LIMIT ${limit}
      `
    : await db.sql<AuditLogRow>`SELECT * FROM audit_logs ORDER BY "timestamp" DESC LIMIT ${limit}`;
  return NextResponse.json(rows.map(auditLogOut));
});
