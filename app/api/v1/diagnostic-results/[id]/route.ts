import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { diagnosticResultOut } from "@/lib/server/serializers";
import { getDiagnosticResultOr404, assertDiagnosticResultInScope, checkDiagnosticResultTransition, writeMachineEvent, getDiagnosticRuleOr404 } from "@/lib/server/diagnostics-helpers";

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "diagnostic.read");
  const row = await getDiagnosticResultOr404(params.id);
  assertDiagnosticResultInScope(scopeOrgId(user), row);
  return NextResponse.json(diagnosticResultOut(row));
});

export const PATCH = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "diagnostic.write");
  const row = await getDiagnosticResultOr404(params.id);
  assertDiagnosticResultInScope(scopeOrgId(actor), row);

  const body = (await req.json()) as { status?: string };
  if (!body.status) return errorResponse(400, "INVALID_BODY", "status is required");
  checkDiagnosticResultTransition(row.status, body.status);

  const now = nowIso();
  const resolvedAt = body.status === "RESOLVED" ? now : null;
  await db.sql`
    UPDATE diagnostic_results SET
      status = ${body.status},
      last_evaluated_at = ${now},
      resolved_at = COALESCE(${resolvedAt}, resolved_at),
      updated_at = ${now},
      updated_by = ${actor.id}
    WHERE id = ${row.id}
  `;
  if (body.status === "RESOLVED") {
    const rule = await getDiagnosticRuleOr404(row.diagnostic_rule_id);
    await writeMachineEvent({
      machineId: row.machine_id, organizationId: row.organization_id, eventType: "DIAGNOSTIC_RESOLVED",
      title: `Diagnostic resolved: ${rule.name}`, diagnosticResultId: row.id,
    });
  }
  const updated = await getDiagnosticResultOr404(row.id);
  return NextResponse.json(diagnosticResultOut(updated));
});
