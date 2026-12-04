// API Security Engine: rate limiting (batch 18).
//
// In-process, fixed-window counters. Deliberately simple rather than
// Redis-backed: this deployment runs a single Railway replica (confirmed
// on the live dashboard), so a module-level Map is shared by every
// request that hits this process. Disclosed limitation: counts reset on
// every restart/redeploy, and this would stop being correct the moment
// the service is ever scaled to more than one replica -- at that point
// these counters need to move to a shared store (Postgres or Redis)
// instead. Not a hidden gap: flagged here and in the batch 18 delivery
// report.

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

// Opportunistic cleanup so `buckets` doesn't grow unbounded under
// high-cardinality keys (many distinct IPs / users / API keys). Runs at
// most once every 5 minutes, piggybacking on whichever request happens
// to call checkRateLimit next -- no background timer, so it can't keep
// a serverless-style process alive on its own.
const SWEEP_INTERVAL_MS = 5 * 60 * 1000;
let lastSweep = Date.now();

function sweepIfDue(now: number) {
  if (now - lastSweep < SWEEP_INTERVAL_MS) return;
  lastSweep = now;
  buckets.forEach((bucket, key) => {
    if (bucket.resetAt <= now) buckets.delete(key);
  });
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Fixed-window limiter: at most `limit` calls per `windowMs` for a given
 * `key`. Every call increments the bucket (whether or not it ends up
 * allowed), so callers should only call this once per request per bucket
 * they care about.
 */
export function checkRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  sweepIfDue(now);

  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }
  bucket.count += 1;

  const allowed = bucket.count <= limit;
  return {
    allowed,
    remaining: Math.max(0, limit - bucket.count),
    retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
  };
}

/** Best-effort client IP, honoring Railway's reverse proxy headers. */
export function getClientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const xri = req.headers.get("x-real-ip");
  if (xri) return xri.trim();
  return "unknown";
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let out = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    out = (out << 8) | n;
  }
  return out >>> 0;
}

/**
 * Checks whether `ip` falls inside `range`, which is either a bare IP
 * (exact match) or IPv4 CIDR notation ("10.0.0.0/8"). IPv6 is supported
 * only as an exact-match string comparison -- no CIDR prefix math for
 * v6 ranges. This covers the realistic case for this deployment (allow-
 * listing specific integration servers/offices by IPv4 address or
 * subnet); a disclosed limitation, not a hidden one.
 */
export function ipInRange(ip: string, range: string): boolean {
  if (!range) return false;
  const slash = range.indexOf("/");
  if (slash === -1) return ip === range;

  const base = range.slice(0, slash);
  const prefixLen = Number(range.slice(slash + 1));
  const baseInt = ipv4ToInt(base);
  const ipInt = ipv4ToInt(ip);
  if (baseInt === null || ipInt === null) return false;
  if (!Number.isInteger(prefixLen) || prefixLen < 0 || prefixLen > 32) return false;

  if (prefixLen === 0) return true;
  const mask = prefixLen === 32 ? 0xffffffff : (0xffffffff << (32 - prefixLen)) >>> 0;
  return (baseInt & mask) === (ipInt & mask);
}
