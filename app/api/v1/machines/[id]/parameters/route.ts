import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { paramDefOut, type ParamDefRow } from "@/lib/server/serializers";

interface MachineParamRow extends ParamDefRow {
  enabled: boolean;
  machine_parameter_id: string;
}

export const GET = withErrorHandling(async (req, { params }) => {
  await requirePermission(req, "parameter.read");
  const machineRows = await db.sql<{ id: string }>`SELECT id FROM machines WHERE id = ${params.id}`;
  if (!machineRows[0]) throw new ApiError(404, "NOT_FOUND", "Machine not found");

  const rows = await db.sql<MachineParamRow>`
    SELECT pd.*, mp.enabled AS enabled, mp.id AS machine_parameter_id
    FROM machine_parameters mp
    JOIN parameter_definitions pd ON pd.id = mp.parameter_definition_id
    WHERE mp.machine_id = ${params.id}
    ORDER BY pd.category, pd.code
  `;
  return NextResponse.json(
    rows.map((r) => ({
      ...paramDefOut(r),
      enabled: r.enabled,
      machine_parameter_id: r.machine_parameter_id,
    }))
  );
});
