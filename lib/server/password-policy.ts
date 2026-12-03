import { db } from "./db";
import { hashPassword, verifyPassword } from "./security";

// Password Policy (batch 16). Backed by the existing system_settings
// key/value store rather than a dedicated table -- see the migration's
// disclosed deviation #1 for why. An org-specific row (organization_id =
// the caller's org) overrides the system-wide default row
// (organization_id IS NULL); a brand-new deployment with no rows at all
// falls back to these same hardcoded defaults so the policy is never
// silently absent.
export interface PasswordPolicy {
  minLength: number;
  historyCount: number;
  maxFailedAttempts: number;
  lockoutDurationMinutes: number;
}

const DEFAULTS: PasswordPolicy = {
  minLength: 12,
  historyCount: 5,
  maxFailedAttempts: 5,
  lockoutDurationMinutes: 15,
};

const KEYS: Record<keyof PasswordPolicy, string> = {
  minLength: "password_policy.min_length",
  historyCount: "password_policy.history_count",
  maxFailedAttempts: "password_policy.max_failed_attempts",
  lockoutDurationMinutes: "password_policy.lockout_duration_minutes",
};

export async function getPasswordPolicy(organizationId: string | null): Promise<PasswordPolicy> {
  const rows = organizationId
    ? await db.sql<{ organization_id: string | null; key: string; value: string }>`
        SELECT organization_id, key, value FROM system_settings
        WHERE key = ANY(${Object.values(KEYS)}) AND (organization_id = ${organizationId} OR organization_id IS NULL)
      `
    : await db.sql<{ organization_id: string | null; key: string; value: string }>`
        SELECT organization_id, key, value FROM system_settings
        WHERE key = ANY(${Object.values(KEYS)}) AND organization_id IS NULL
      `;

  // Prefer the org-specific row over the system default when both exist
  // for the same key. Process system-default (NULL) rows first so a
  // later org-specific row for the same key always overwrites it.
  const byKey = new Map<string, string>();
  const ordered = [...rows].sort((a, b) => (a.organization_id === null ? -1 : 1) - (b.organization_id === null ? -1 : 1));
  for (const r of ordered) {
    byKey.set(r.key, r.value);
  }

  const policy = { ...DEFAULTS };
  for (const field of Object.keys(KEYS) as (keyof PasswordPolicy)[]) {
    const raw = byKey.get(KEYS[field]);
    if (raw === undefined) continue;
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 0) policy[field] = n;
  }
  return policy;
}

/** Returns a human-readable validation error, or null if the password satisfies the policy's length rule. */
export function validatePasswordLength(password: string, policy: PasswordPolicy): string | null {
  if (password.length < policy.minLength) {
    return `Password must be at least ${policy.minLength} characters`;
  }
  return null;
}

/**
 * Checks a candidate new password against the user's stored history
 * (most recent `policy.historyCount` entries). Returns true if it's a
 * reuse that should be rejected. historyCount <= 0 disables the check.
 */
export async function isPasswordReused(userId: string, candidate: string, policy: PasswordPolicy): Promise<boolean> {
  if (policy.historyCount <= 0) return false;
  const rows = await db.sql<{ password_hash: string }>`
    SELECT password_hash FROM password_history WHERE user_id = ${userId}
    ORDER BY created_at DESC LIMIT ${policy.historyCount}
  `;
  for (const row of rows) {
    if (await verifyPassword(candidate, row.password_hash)) return true;
  }
  return false;
}

/** Records a password hash (the one being replaced, or the initial one at creation) into history. */
export async function recordPasswordHistory(userId: string, passwordHash: string): Promise<void> {
  await db.sql`
    INSERT INTO password_history (id, user_id, password_hash, created_at)
    VALUES (${crypto.randomUUID()}, ${userId}, ${passwordHash}, now())
  `;
}

export { hashPassword, verifyPassword };
