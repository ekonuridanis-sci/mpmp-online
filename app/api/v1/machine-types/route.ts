import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";

interface MachineTypeRow {
  id: string;
  code: string;
  name: string;
}

// Read-only reference list (global, no organization scoping) -- added
// alongside Condition Rules so its create form can offer a machine type
// picker; this table already existed but had no route of its own yet.
export const GET = withErrorHandling(async (req) => {
  await requirePermission(req, "machine.read");
  const rows = await db.sql<MachineTypeRow>`SELECT id, code, name FROM machine_types ORDER BY name`;
  return NextResponse.json(rows);
});
