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

  // audit_logs carries organization_id directly (part of the base init
  // schema), so scoping needs no join through users. Rows with a null
  // organization_id (e.g. system-level actions) are included for
  // SUPER_ADMIN/ORG_ADMIN's own org view would otherwise never see them;
  // scoped non-admins also see them since they can't be attributed
  // elsewhere -- same documented limitation as the original, which does
  // not attempt full entity-based scoping (e.g. site/machine ownership)
  // for the audit log either.
  const rows = orgId
    ? await db.sql<AuditLogRow>`
        SELECT * FROM audit_logs
        WHERE organization_id = ${orgId} OR organization_id IS NULL
        ORDER BY created_at DESC
        LIMIT ${limit}
      `
    : await db.sql<AuditLogRow>`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ${limit}`;
  return NextResponse.json(rows.map(auditLogOut));
});
