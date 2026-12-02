import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { scopedMachineOr404 } from "@/lib/server/analytics-helpers";
import { suggestBaseline } from "@/lib/server/targets-helpers";
import { resolvePeriod, PERIOD_PRESETS, type PeriodPreset } from "@/lib/server/reporting-helpers";

// Computes a PERIOD_AVERAGE baseline suggestion from real history WITHOUT
// persisting it -- the caller reviews it, then POSTs /baselines separately
// to save it. Requires machine.write (not just .read) because this is the
// first step of a write workflow, consistent with how the rest of this
// batch gates target/baseline creation.
export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "machine.write");
  const orgId = scopeOrgId(actor);
  const body = (await req.json()) as { machine_id?: string; definition_code?: string; period_preset?: string; unit_label?: string };
  if (!body.machine_id || !body.definition_code || !body.period_preset) {
    return errorResponse(400, "INVALID_BODY", "machine_id, definition_code and period_preset are required");
  }
  if (!(PERIOD_PRESETS as readonly string[]).includes(body.period_preset)) {
    return errorResponse(400, "INVALID_BODY", `period_preset must be one of ${PERIOD_PRESETS.join(", ")}`);
  }
  await scopedMachineOr404(body.machine_id, orgId);
  const { start, end } = resolvePeriod(body.period_preset as PeriodPreset);
  const suggestion = await suggestBaseline(body.machine_id, body.definition_code, start, end, body.unit_label ?? null);
  if (!suggestion) {
    return NextResponse.json({ found: false, message: "No calculated data in this period to suggest a baseline from." });
  }
  return NextResponse.json({ found: true, suggestion });
});
