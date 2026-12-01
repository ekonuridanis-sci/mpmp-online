import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";

export const GET = withErrorHandling(async (req) => {
  const user = await getCurrentUser(req);
  return NextResponse.json({
    id: user.id,
    email: user.email,
    full_name: user.full_name,
    organization_id: user.organization_id,
    roles: user.roles,
    permissions: [...user.permissions].sort(),
  });
});
