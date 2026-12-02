import { NextResponse } from "next/server";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { getMachineOr404, assertMachineInScope } from "@/lib/server/diagnostics-helpers";
import { computeHistorianAggregates, AGGREGATE_BUCKET_SIZES, AGGREGATE_METHODS } from "@/lib/server/historian-helpers";

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "historian.manage");
  const orgId = scopeOrgId(actor);
  const body = (await req.json()) as {
    machine_id?: string; parameter_definition_id?: string;
    bucket_size?: string; method?: string; from?: string; to?: string;
  };
  if (!body.machine_id || !body.parameter_definition_id || !body.bucket_size || !body.method || !body.from || !body.to) {
    return errorResponse(400, "INVALID_BODY", "machine_id, parameter_definition_id, bucket_size, method, from and to are required");
  }
  if (!(AGGREGATE_BUCKET_SIZES as readonly string[]).includes(body.bucket_size)) {
    return errorResponse(400, "INVALID_BODY", `bucket_size must be one of ${AGGREGATE_BUCKET_SIZES.join(", ")}`);
  }
  if (!(AGGREGATE_METHODS as readonly string[]).includes(body.method)) {
    return errorResponse(400, "INVALID_BODY", `method must be one of ${AGGREGATE_METHODS.join(", ")}`);
  }
  const machine = await getMachineOr404(body.machine_id);
  assertMachineInScope(orgId, machine);

  // computeHistorianAggregates raises a clean 400 (via ApiError) before
  // any computation when method=SUM is requested for a non-cumulative
  // parameter -- the non-summable-parameter guard (migration header #8).
  const bucketCount = await computeHistorianAggregates(
    machine.id,
    body.parameter_definition_id,
    body.bucket_size as "HOUR" | "DAY",
    body.method as "AVG" | "MIN" | "MAX" | "SUM" | "LAST",
    body.from,
    body.to
  );
  return NextResponse.json({ buckets_computed: bucketCount });
});
