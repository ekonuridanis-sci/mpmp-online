import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { paramDefOut, type ParamDefRow } from "@/lib/server/serializers";
import { getMachineOr404, assertMachineInScope } from "@/lib/server/diagnostics-helpers";

interface MachineParamRow extends ParamDefRow {
  enabled: boolean;
  machine_parameter_id: string;
}

// Security fix (batch 17): no org check on the machine lookup here --
// see machines/[id]/route.ts's comment for the full explanation. Same fix.
export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "parameter.read");
  const orgId = scopeOrgId(user);
  const machine = await getMachineOr404(params.id);
  assertMachineInScope(orgId, machine);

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
