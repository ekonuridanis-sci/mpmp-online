import crypto from "node:crypto";
import { ApiError } from "./http";
import type { AuthUser } from "./auth-helpers";
import { hasPermission } from "./auth-helpers";

// Ported from the Python backend's app/services/api_key_service.py:
// assert_scopes_grantable() -- an actor can only grant an API key scopes
// that the actor itself already holds (anti-privilege-escalation guard).
// SUPER_ADMIN (or an actor holding the literal "ALL" permission) can grant
// any known scope.
export function assertScopesGrantable(actor: AuthUser, scopes: string[]) {
  if (!Array.isArray(scopes) || scopes.length === 0) {
    throw new ApiError(400, "INVALID_BODY", "scopes must be a non-empty array");
  }
  for (const scope of scopes) {
    if (!hasPermission(actor, scope)) {
      throw new ApiError(403, "FORBIDDEN", `Cannot grant a scope you do not hold: ${scope}`);
    }
  }
}

// Ported from the Python backend's app/core/security.py:
// generate_api_key() -> secrets.token_urlsafe(32)
// hash_api_key()     -> SHA-256 hex (NOT Argon2id/bcrypt -- an API key is
//                        looked up on every machine-to-machine request, so
//                        a fast, deterministic hash is used deliberately;
//                        see the original ApiKey model's docstring).
const KEY_PREFIX_LEN = 10;

export function generateApiKey(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashApiKey(key: string): string {
  return crypto.createHash("sha256").update(key, "utf8").digest("hex");
}

export function verifyApiKey(key: string, hash: string): boolean {
  const candidate = Buffer.from(hashApiKey(key), "hex");
  const expected = Buffer.from(hash, "hex");
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export function keyPrefixOf(rawKey: string): string {
  return rawKey.slice(0, KEY_PREFIX_LEN);
}

export interface ApiClientRow {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
}

export function apiClientOut(c: ApiClientRow) {
  return {
    id: c.id,
    organization_id: c.organization_id,
    name: c.name,
    description: c.description,
    is_active: c.is_active,
    created_at: c.created_at,
  };
}

export interface ApiKeyRow {
  id: string;
  api_client_id: string;
  key_prefix: string;
  scopes: unknown;
  expires_at: string | null;
  revoked_at: string | null;
  last_used_at: string | null;
  rate_limit_override: number | null;
  allowed_ip_ranges: unknown;
  created_at: string;
}

export function apiKeyOut(k: ApiKeyRow) {
  const now = Date.now();
  const expiresAtMs = k.expires_at ? new Date(k.expires_at).getTime() : null;
  const status = k.revoked_at ? "REVOKED" : expiresAtMs !== null && expiresAtMs < now ? "EXPIRED" : "ACTIVE";
  return {
    id: k.id,
    api_client_id: k.api_client_id,
    key_prefix: k.key_prefix,
    scopes: k.scopes,
    status,
    expires_at: k.expires_at,
    revoked_at: k.revoked_at,
    last_used_at: k.last_used_at,
    rate_limit_override: k.rate_limit_override,
    allowed_ip_ranges: k.allowed_ip_ranges,
    created_at: k.created_at,
  };
}
