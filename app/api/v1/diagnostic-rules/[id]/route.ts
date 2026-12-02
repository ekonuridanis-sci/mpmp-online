import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { diagnosticRuleOut } from "@/lib/server/serializers";
import { getDiagnosticRuleOr404 } from "@/lib/server/diagnostics-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  await requirePermission(req, "diagnostic.read");
  const row = await getDiagnosticRuleOr404(params.id);
  return NextResponse.json(diagnosticRuleOut(row));
});

export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "diagnostic.write");
  const row = await getDiagnosticRuleOr404(params.id);
  const body = (await req.json()) as {
    name?: string;
    description?: string;
    potential_causes?: string;
    recommended_inspections?: string;
    is_enabled?: boolean;
  };
  const now = nowIso();
  await db.sql`
    UPDATE diagnostic_rules SET
      name = COALESCE(${body.name ?? null}, name),
      description = COALESCE(${body.description ?? null}, description),
      potential_causes = COALESCE(${body.potential_causes ?? null}, potential_causes),
      recommended_inspections = COALESCE(${body.recommended_inspections ?? null}, recommended_inspections),
      is_enabled = COALESCE(${body.is_enabled ?? null}, is_enabled),
      updated_at = ${now},
      updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  const updated = await getDiagnosticRuleOr404(row.id);
  return NextResponse.json(diagnosticRuleOut(updated));
});

export const DELETE = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "diagnostic.delete");
  const row = await getDiagnosticRuleOr404(params.id);
  const now = nowIso();
  await db.sql`UPDATE diagnostic_rules SET deleted_at = ${now}, is_enabled = false, updated_at = ${now}, updated_by = ${actor.id} WHERE id = ${row.id}`;
  return new NextResponse(null, { status: 204 });
});
