import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { generateSecret as generateTotpSecret, generateURI as generateTotpUri, verify as verifyTotpCode } from "otplib";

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

// Returns both the signed token and its jti so the caller (the login and
// MFA-challenge routes) can insert the matching user_sessions row --
// batch 15, see that migration's header for the full disclosed-deviations
// list. The jti claim itself existed since the very first migration but,
// until this batch, was never checked against anything on the way back in.
export async function createAccessToken(userId: string): Promise<{ token: string; jti: string }> {
  const now = Math.floor(Date.now() / 1000);
  const jti = crypto.randomUUID();
  const token = await new SignJWT({ sub: userId, type: "access", jti })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(now)
    .setExpirationTime(now + ACCESS_TOKEN_EXPIRE_MINUTES * 60)
    .sign(jwtSecretKey());
  return { token, jti };
}

export async function decodeToken(token: string): Promise<{ sub: string; [k: string]: unknown }> {
  const { payload } = await jwtVerify(token, jwtSecretKey());
  return payload as { sub: string; [k: string]: unknown };
}

// MFA challenge token (batch 15): issued by /auth/login in place of a real
// access token when the user has ACTIVE MFA, and redeemed by
// /auth/mfa/challenge. Short-lived (5 min), stateless (no server-side
// challenge record) -- its own short expiry plus the requirement to
// present a real TOTP/recovery code is the only thing standing between it
// and a real session, which is the same trust model the rest of this
// codebase's JWTs already use.
const MFA_CHALLENGE_EXPIRE_MINUTES = 5;

export async function createMfaChallengeToken(userId: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ sub: userId, type: "mfa_challenge" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(now)
    .setExpirationTime(now + MFA_CHALLENGE_EXPIRE_MINUTES * 60)
    .sign(jwtSecretKey());
}

// TOTP (RFC 6238) helpers, batch 15. See migration deviation #2: the
// secret is stored directly (not reversibly encrypted) because
// verification requires reading it back, same as any TOTP implementation.
export function generateMfaSecret(): string {
  return generateTotpSecret();
}

export function buildMfaOtpauthUri(email: string, secret: string): string {
  return generateTotpUri({ issuer: "MPMP", label: email, secret });
}

export async function verifyMfaCode(secret: string, code: string): Promise<boolean> {
  // otplib's verify() throws (rather than returning invalid) when the
  // token isn't a well-formed 6-digit TOTP string -- which is exactly the
  // shape of our recovery codes (XXXXX-XXXXX). Callers try this first and
  // fall back to recovery-code verification on a false result, so any
  // malformed input must resolve to "not a valid TOTP code", not an
  // uncaught exception bubbling up as a 500.
  try {
    const result = await verifyTotpCode({ secret, token: code });
    return result.valid === true;
  } catch {
    return false;
  }
}

// Recovery codes (batch 15): 8 single-use codes, generated once when MFA
// is activated, shown to the user exactly once, stored only as bcrypt
// hashes (reusing the same hashing primitive as passwords -- bcrypt
// doesn't care what string it hashes).
export function generateRecoveryCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const bytes = crypto.getRandomValues(new Uint8Array(5));
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
    codes.push(`${hex.slice(0, 5)}-${hex.slice(5, 10)}`);
  }
  return codes;
}

export async function hashRecoveryCode(code: string): Promise<string> {
  return bcrypt.hash(code, SALT_ROUNDS);
}

export async function verifyRecoveryCode(code: string, hash: string): Promise<boolean> {
  return bcrypt.compare(code, hash);
}
