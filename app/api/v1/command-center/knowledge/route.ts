import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { db } from "@/lib/server/db";
import { decisionKnowledgeOut, type DecisionKnowledgeRow } from "@/lib/server/serializers";

// Built only from conclusively verified cases (migration header deviation
// #7) -- a row here only ever exists because /decision-cases/{id}/verify
// produced a conclusive IMPROVED/WORSENED/NO_CHANGE result. Every entry's
// own disclaimer column is NOT NULL DEFAULT-pinned at the database level.
export const GET = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "command_center.view");
  const orgId = scopeOrgId(actor);
  const rows = orgId
    ? await db.sql<DecisionKnowledgeRow>`SELECT * FROM decision_knowledge WHERE organization_id = ${orgId} AND is_latest = true ORDER BY created_at DESC`
    : await db.sql<DecisionKnowledgeRow>`SELECT * FROM decision_knowledge WHERE is_latest = true ORDER BY created_at DESC`;
  return NextResponse.json(rows.map(decisionKnowledgeOut));
});
