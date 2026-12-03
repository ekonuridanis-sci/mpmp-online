import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { getBatchDetail, getBatchOr404, assertBatchInScope } from "@/lib/server/measurement-helpers";

// Security fix (batch 17): no org check at all -- a user could previously
// submit fabricated measurement readings into another organization's
// batch. See measurement-helpers.ts's comment for the full explanation.
export const PUT = withErrorHandling(async (req, { params }) => {
  const actor = await requirePermission(req, "measurement.write");
  const batchId = params.id;

  const scoped = await getBatchOr404(batchId);
  assertBatchInScope(scopeOrgId(actor), scoped);
  const batch = { id: scoped.id, machine_id: scoped.machine_id };

  const machineRows = await db.sql<{ machine_type_id: string }>`SELECT machine_type_id FROM machines WHERE id = ${batch.machine_id}`;
  const machine = machineRows[0];
  if (!machine) throw new ApiError(404, "NOT_FOUND", "Machine not found");

  const pdefRows = await db.sql<{ id: string; code: string }>`
    SELECT id, code FROM parameter_definitions WHERE machine_type_id = ${machine.machine_type_id}
  `;
  const pdefByCode = new Map(pdefRows.map((p) => [p.code, p.id]));

  const body = (await req.json()) as { values?: Record<string, number | null> };
  const values = body.values || {};

  for (const [code, value] of Object.entries(values)) {
    const pdefId = pdefByCode.get(code);
    if (!pdefId) continue;
    const existing = await db.sql<{ id: string }>`
      SELECT id FROM measurements WHERE batch_id = ${batchId} AND parameter_definition_id = ${pdefId}
    `;
    if (existing[0]) {
      await db.sql`
        UPDATE measurements SET value_raw = ${value}, value_normalized = ${value}, validation_status = 'PENDING', updated_at = now()
        WHERE id = ${existing[0].id}
      `;
    } else {
      const now = nowIso();
      await db.sql`
        INSERT INTO measurements (id, batch_id, parameter_definition_id, value_raw, value_normalized, validation_status, created_at, updated_at)
        VALUES (${newId()}, ${batchId}, ${pdefId}, ${value}, ${value}, 'PENDING', ${now}, ${now})
      `;
    }
  }

  const detail = await getBatchDetail(batchId);
  return NextResponse.json(detail);
});
