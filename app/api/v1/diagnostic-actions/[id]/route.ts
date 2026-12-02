import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { diagnosticActionOut, type DiagnosticActionRow } from "@/lib/server/serializers";
import { getDiagnosticResultOr404, assertDiagnosticResultInScope } from "@/lib/server/diagnostics-helpers";

async function getActionOr404(id: string): Promise<DiagnosticActionRow> {
  const rows = await db.sql<DiagnosticActionRow>`SELECT * FROM diagnostic_actions WHERE id = ${id}`;
  const row = rows[0];
  if (!row) throw new ApiError(404, "NOT_FOUND", "Diagnostic action not found");
  return row;
}

export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "diagnostic.write");
  const action = await getActionOr404(params.id);
  const result = await getDiagnosticResultOr404(action.diagnostic_result_id);
  assertDiagnosticResultInScope(scopeOrgId(actor), result);

  const body = (await req.json()) as { status?: string; description?: string; assigned_to?: string; due_date?: string };
  const now = nowIso();
  const completedAt = body.status === "DONE" ? now : null;
  await db.sql`
    UPDATE diagnostic_actions SET
      description = COALESCE(${body.description ?? null}, description),
      assigned_to = COALESCE(${body.assigned_to ?? null}, assigned_to),
      due_date = COALESCE(${body.due_date ?? null}, due_date),
      status = COALESCE(${body.status ?? null}, status),
      completed_at = COALESCE(${completedAt}, completed_at),
      updated_at = ${now},
      updated_by = ${actor.id}
    WHERE id = ${action.id}
  `;
  const updated = await getActionOr404(action.id);
  return NextResponse.json(diagnosticActionOut(updated));
});
