import { NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { verifyPassword, createAccessToken } from "@/lib/server/security";
import { errorResponse, withErrorHandling } from "@/lib/server/http";
import { loadUserById } from "@/lib/server/auth-helpers";

interface UserRow {
  id: string;
  organization_id: string | null;
  email: string;
  full_name: string;
  password_hash: string;
  is_active: boolean;
  failed_login_count: number;
  locked_until: string | null;
}

async function userOut(userId: string) {
  const authUser = await loadUserById(userId);
  if (!authUser) throw new Error("user disappeared after successful login");
  return {
    id: authUser.id,
    email: authUser.email,
    full_name: authUser.full_name,
    organization_id: authUser.organization_id,
    roles: authUser.roles,
    permissions: [...authUser.permissions].sort(),
  };
}

export const POST = withErrorHandling(async (req) => {
  let body: { email?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return errorResponse(400, "INVALID_BODY", "Request body must be JSON");
  }
  const email = body.email?.trim();
  const password = body.password;
  if (!email || !password) {
    return errorResponse(400, "INVALID_BODY", "email and password are required");
  }

  const invalidCreds = () => errorResponse(401, "INVALID_CREDENTIALS", "Invalid email or password");

  const rows = await db.sql<UserRow>`
    SELECT id, organization_id, email, full_name, password_hash, is_active, failed_login_count, locked_until
    FROM users WHERE email = ${email}
  `;
  const user = rows[0];
  if (!user || !user.is_active) return invalidCreds();

  if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
    return errorResponse(423, "ACCOUNT_LOCKED", "Account temporarily locked");
  }

  const ok = await verifyPassword(password, user.password_hash);
  if (!ok) {
    const newCount = (user.failed_login_count || 0) + 1;
    if (newCount >= 5) {
      const lockedUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      await db.sql`UPDATE users SET failed_login_count = ${newCount}, locked_until = ${lockedUntil}, updated_at = now() WHERE id = ${user.id}`;
    } else {
      await db.sql`UPDATE users SET failed_login_count = ${newCount}, updated_at = now() WHERE id = ${user.id}`;
    }
    return invalidCreds();
  }

  await db.sql`UPDATE users SET failed_login_count = 0, locked_until = NULL, updated_at = now() WHERE id = ${user.id}`;

  const token = await createAccessToken(user.id);
  return NextResponse.json({ access_token: token, user: await userOut(user.id) });
});
