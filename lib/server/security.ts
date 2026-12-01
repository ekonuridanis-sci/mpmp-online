import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";

// Deviation from the original Python backend (disclosed to the user):
// the original used Argon2id (passlib). Netlify Functions run in a
// serverless Node runtime where native Argon2 bindings are unreliable,
// so this port uses bcryptjs (pure JS, well-audited) instead. All seed
// password hashes were re-generated as bcrypt for this reason.
const SALT_ROUNDS = 10;

export async function hashPassword(raw: string): Promise<string> {
  return bcrypt.hash(raw, SALT_ROUNDS);
}

export async function verifyPassword(raw: string, hashed: string): Promise<boolean> {
  return bcrypt.compare(raw, hashed);
}

const ACCESS_TOKEN_EXPIRE_MINUTES = 60;

function jwtSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not set");
  return new TextEncoder().encode(secret);
}

export async function createAccessToken(userId: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ sub: userId, type: "access", jti: crypto.randomUUID() })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(now)
    .setExpirationTime(now + ACCESS_TOKEN_EXPIRE_MINUTES * 60)
    .sign(jwtSecretKey());
}

export async function decodeToken(token: string): Promise<{ sub: string; [k: string]: unknown }> {
  const { payload } = await jwtVerify(token, jwtSecretKey());
  return payload as { sub: string; [k: string]: unknown };
}
