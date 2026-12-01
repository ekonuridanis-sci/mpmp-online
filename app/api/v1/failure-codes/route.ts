import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { failureCodeOut, type FailureCodeRow } from "@/lib/server/serializers";

// Org-independent catalogue, same as the original FailureCode model.
export const GET = withErrorHandling(async (req) => {
  await requirePermission(req, "condition.view");
  const rows = await db.sql<FailureCodeRow>`SELECT * FROM failure_codes WHERE deleted_at IS NULL ORDER BY code`;
  return NextResponse.json(rows.map(failureCodeOut));
});

export const POST = withErrorHandling(async (req) => {
  const actor = await requirePermission(req, "condition.write");
  const body = (await req.json()) as { code?: string; category?: string; description?: string };
  if (!body.code || !body.category) {
    return errorResponse(400, "INVALID_BODY", "code and category are required");
  }
  const id = newId();
  const now = nowIso();
  await db.sql`
    INSERT INTO failure_codes (id, code, category, description, is_active, created_at, updated_at, created_by, updated_by)
    VALUES (${id}, ${body.code}, ${body.category}, ${body.description ?? null}, true, ${now}, ${now}, ${actor.id}, ${actor.id})
  `;
  const rows = await db.sql<FailureCodeRow>`SELECT * FROM failure_codes WHERE id = ${id}`;
  return NextResponse.json(failureCodeOut(rows[0]), { status: 201 });
});
