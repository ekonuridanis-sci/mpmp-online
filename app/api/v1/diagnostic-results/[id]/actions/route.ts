import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { diagnosticActionOut, type DiagnosticActionRow } from "@/lib/server/serializers";
import { getDiagnosticResultOr404, assertDiagnosticResultInScope } from "@/lib/server/diagnostics-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "diagnostic.read");
  const result = await getDiagnosticResultOr404(params.id);
  assertDiagnosticResultInScope(scopeOrgId(user), result);
  const rows = await db.sql<DiagnosticActionRow>`SELECT * FROM diagnostic_actions WHERE diagnostic_result_id = ${result.id} ORDER BY created_at DESC`;
  return NextResponse.json(rows.map(diagnosticActionOut));
});

export const POST = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "diagnostic.write");
  const result = await getDiagnosticResultOr404(params.id);
  assertDiagnosticResultInScope(scopeOrgId(actor), result);

  const body = (await req.json()) as { description?: string; assigned_to?: string; due_date?: string };
  if (!body.description) return errorResponse(400, "INVALID_BODY", "description is required");

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO diagnostic_actions (id, diagnostic_result_id, description, assigned_to, due_date, status, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${result.id}, ${body.description}, ${body.assigned_to ?? null}, ${body.due_date ?? null}, 'OPEN', ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<DiagnosticActionRow>`SELECT * FROM diagnostic_actions WHERE id = ${id}`;
  return NextResponse.json(diagnosticActionOut(rows[0]), { status: 201 });
});
