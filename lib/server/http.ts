import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "./rate-limit";

export function errorResponse(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// API Security Engine (batch 18): a rate-limit rejection is an ApiError
// like any other (so withErrorHandling's existing catch block handles
// it), but it also needs to surface a Retry-After header, which plain
// ApiError does not carry.
export class RateLimitError extends ApiError {
  retryAfterSeconds: number;
  constructor(message: string, retryAfterSeconds: number) {
    super(429, "RATE_LIMITED", message);
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

// Baseline, global per-IP flood guard applied to every API route via
// withErrorHandling below -- deliberately generous (not meant to replace
// the tighter, endpoint-specific limits on login/MFA/password routes,
// only to stop gross abuse or a runaway script/loop from one IP). Both
// numbers are overridable via env vars without a code change/redeploy
// surprise if the default ever needs tuning for real traffic patterns.
const GLOBAL_RATE_LIMIT = Number(process.env.RATE_LIMIT_GLOBAL_PER_MINUTE) || 300;
const GLOBAL_RATE_WINDOW_MS = 60_000;

export function toJsonable(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(toJsonable);
  if (typeof value === "bigint") return Number(value);
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = toJsonable(v);
    }
    return out;
  }
  return value;
}

type Handler = (req: Request, ctx: { params: Record<string, string> }) => Promise<Response>;

export function withErrorHandling(handler: Handler): Handler {
  return async (req, ctx) => {
    try {
      // Batch 18: every API route goes through this one wrapper, so this
      // is the single place a baseline per-IP rate limit protects the
      // whole app with zero changes needed in the ~200 route files that
      // already call withErrorHandling. Checked before the handler runs,
      // so an over-limit caller never reaches the database at all.
      const ip = getClientIp(req);
      const globalCheck = checkRateLimit(`global:${ip}`, GLOBAL_RATE_LIMIT, GLOBAL_RATE_WINDOW_MS);
      if (!globalCheck.allowed) {
        throw new RateLimitError("Too many requests", globalCheck.retryAfterSeconds);
      }
      return await handler(req, ctx);
    } catch (e) {
      if (e instanceof RateLimitError) {
        const res = errorResponse(e.status, e.code, e.message);
        res.headers.set("Retry-After", String(e.retryAfterSeconds));
        return res;
      }
      if (e instanceof ApiError) {
        return errorResponse(e.status, e.code, e.message);
      }
      console.error(e);
      return errorResponse(500, "INTERNAL_ERROR", e instanceof Error ? e.message : "Internal error");
    }
  };
}
