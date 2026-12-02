import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { performanceTargetOut, type PerformanceTargetRow } from "@/lib/server/serializers";
import { SCOPE_TYPES, DIRECTIONS } from "@/lib/server/targets-helpers";

// Lists every target the caller's organization owns (never another org's,
// even for a platform-wide-looking scope -- a target is always owned by
// one organization, there is no platform-wide performance_targets row).
export const GET = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "machine.read");
  const orgId = scopeOrgId(actor);
  const url = new URL(req.url);
  const definitionCode = url.searchParams.get("definition_code");
  const rows = orgId
    ? await db.sql<PerformanceTargetRow>`
        SELECT * FROM performance_targets WHERE organization_id = ${orgId} AND deleted_at IS NULL
          AND (${definitionCode}::text IS NULL OR definition_code = ${definitionCode})
        ORDER BY effective_from DESC
      `
    : await db.sql<PerformanceTargetRow>`
        SELECT * FROM performance_targets WHERE deleted_at IS NULL
          AND (${definitionCode}::text IS NULL OR definition_code = ${definitionCode})
        ORDER BY effective_from DESC
      `;
  return NextResponse.json(rows.map(performanceTargetOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "machine.write");
  const body = (await req.json()) as {
    scope_type?: string;
    machine_id?: string;
    site_id?: string;
    machine_type_id?: string;
    organization_id?: string;
    definition_code?: string;
    target_value?: number;
    unit_label?: string;
    direction?: string;
    excellent_deviation_pct?: number;
    warning_deviation_pct?: number;
    critical_deviation_pct?: number;
    effective_from?: string;
    source?: string;
  };
  if (
    !body.scope_type ||
    !body.definition_code ||
    body.target_value === undefined ||
    !body.direction ||
    body.excellent_deviation_pct === undefined ||
    body.warning_deviation_pct === undefined ||
    body.critical_deviation_pct === undefined ||
    !body.effective_from
  ) {
    return errorResponse(400, "INVALID_BODY", "scope_type, definition_code, target_value, direction, excellent_deviation_pct, warning_deviation_pct, critical_deviation_pct and effective_from are required");
  }
  if (!(SCOPE_TYPES as readonly string[]).includes(body.scope_type)) return errorResponse(400, "INVALID_BODY", `scope_type must be one of ${SCOPE_TYPES.join(", ")}`);
  if (!(DIRECTIONS as readonly string[]).includes(body.direction)) return errorResponse(400, "INVALID_BODY", `direction must be one of ${DIRECTIONS.join(", ")}`);

  const scopeFieldByType: Record<string, "machine_id" | "site_id" | "machine_type_id" | null> = {
    MACHINE: "machine_id",
    SITE: "site_id",
    MACHINE_TYPE: "machine_type_id",
    ORGANIZATION: null,
  };
  const requiredField = scopeFieldByType[body.scope_type];
  if (requiredField && !body[requiredField]) {
    return errorResponse(400, "INVALID_BODY", `scope_type ${body.scope_type} requires ${requiredField}`);
  }

  const isSuperAdmin = actor.roles.includes("SUPER_ADMIN");
  const orgId = scopeOrgId(actor);
  let organizationId: string;
  if (isSuperAdmin) {
    if (!body.organization_id) return errorResponse(400, "INVALID_BODY", "organization_id is required (no platform-wide target exists)");
    organizationId = body.organization_id;
  } else {
    if (body.organization_id && body.organization_id !== orgId) {
      throw new ApiError(403, "FORBIDDEN", "Cannot create a target outside your own organization");
    }
    organizationId = orgId as string;
  }

  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO performance_targets (
      id, organization_id, scope_type, machine_id, site_id, machine_type_id, definition_code, target_value, unit_label,
      direction, excellent_deviation_pct, warning_deviation_pct, critical_deviation_pct, effective_from, source,
      is_demo, created_at, updated_at, created_by, updated_by
    ) VALUES (
      ${id}, ${organizationId}, ${body.scope_type}, ${requiredField === "machine_id" ? body.machine_id : null},
      ${requiredField === "site_id" ? body.site_id : null}, ${requiredField === "machine_type_id" ? body.machine_type_id : null},
      ${body.definition_code}, ${body.target_value}, ${body.unit_label ?? null}, ${body.direction},
      ${body.excellent_deviation_pct}, ${body.warning_deviation_pct}, ${body.critical_deviation_pct}, ${body.effective_from},
      ${body.source ?? null}, false, ${now}, ${now}, ${actor.id}, ${actor.id}
    )
  `;
  const rows = await db.sql<PerformanceTargetRow>`SELECT * FROM performance_targets WHERE id = ${id}`;
  return NextResponse.json(performanceTargetOut(rows[0]), { status: 201 });
});
