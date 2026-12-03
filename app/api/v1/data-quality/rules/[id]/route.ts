import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { dataQualityRuleOut } from "@/lib/server/serializers";
import { getDataQualityRuleOr404 } from "@/lib/server/historian-helpers";

// Security fix (batch 17): no org check at all -- see the sibling list
// route's comment for the full explanation. Same nullable-org convention.
export const PUT = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "historian.manage");
  const rule = await getDataQualityRuleOr404(params.id);
  const orgId = scopeOrgId(actor);
  if (orgId !== null && rule.organization_id !== null && rule.organization_id !== orgId) {
    throw new ApiError(404, "NOT_FOUND", "Data quality rule not found");
  }
  const body = (await req.json()) as { threshold_value?: number; is_active?: boolean };

  const now = nowIso();
  await db.sql`
    UPDATE data_quality_rules SET
      threshold_value = COALESCE(${body.threshold_value ?? null}, threshold_value),
      is_active = COALESCE(${body.is_active ?? null}, is_active),
      updated_at = ${now},
      updated_by = ${actor.id}
    WHERE id = ${rule.id}
  `;
  const rows = await db.sql`SELECT * FROM data_quality_rules WHERE id = ${rule.id}`;
  return NextResponse.json(dataQualityRuleOut(rows[0] as any));
});
