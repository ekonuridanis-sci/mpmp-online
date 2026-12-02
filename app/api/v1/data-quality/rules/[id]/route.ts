import { NextResponse } from "next/server";
import { db, nowIso } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { dataQualityRuleOut } from "@/lib/server/serializers";
import { getDataQualityRuleOr404 } from "@/lib/server/historian-helpers";

export const PUT = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "historian.manage");
  const rule = await getDataQualityRuleOr404(params.id);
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
