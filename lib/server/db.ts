import postgres from "postgres";

// mpmp-online originally ran on Netlify: Netlify Git CD for hosting plus
// @netlify/database (a thin wrapper over a Neon-backed Postgres instance
// and the `waddler` query builder) for the database, exposing `db.sql` as
// a tagged-template query function with its own `db.sql.unsafe(query,
// params)` escape hatch for dynamic WHERE/ORDER BY/etc. clauses built as
// strings with `$1, $2, ...` placeholders.
//
// Netlify's account-wide monthly credit pool (covering deploys, compute,
// bandwidth and web requests together) was exhausted, pausing every
// project on the account with no payment-free way to unblock it before
// the next billing cycle. Per the user's explicit choice to migrate fully
// off Netlify rather than wait or pay, the stack has moved to Railway:
// a plain Railway Postgres service for the database (no proprietary
// wrapper) and a Railway web service (Nixpacks, building/starting this
// same Next.js app from the same GitHub repo) for hosting.
//
// To avoid touching every one of the ~150 files across lib/server and
// app/api/v1 that call `db.sql` / `db.sql.unsafe`, this file re-implements
// those exact two entry points on top of the `postgres` package
// (porsager/postgres) talking directly to Railway's Postgres via
// DATABASE_URL. Every call site elsewhere in the codebase is unchanged --
// only this file's internals changed. The row shapes this app already
// expects (numeric columns as strings needing `Number(...)`, date/timestamp
// columns as Date-like objects handled via the existing driver-agnostic
// `toDateStr` duck-typing in serializers.ts) match postgres.js's own
// defaults, which is the standard/plain Postgres wire behavior -- not a
// Netlify- or waddler-specific quirk -- so no call site needed to change
// for that reason either.
//
// The connection is still created lazily (on first use), not at module
// load time, for the same reason as before: Next.js's build-time "collect
// page data" step imports every route module just to inspect it, and an
// eager connection attempt would throw if DATABASE_URL isn't set in the
// build environment. It only needs to be set at runtime (Railway injects
// it automatically once a Postgres service is linked to this one).
let client: ReturnType<typeof postgres> | null = null;

function getClient() {
  if (!client) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set");
    }
    client = postgres(connectionString, {
      // "prefer" uses TLS when the server offers it (Railway's public
      // proxy, Neon, Supabase, ...) and falls back to a plain connection
      // when it doesn't (Railway's private in-project network) -- unlike
      // "require", it never hard-fails either way.
      ssl: "prefer",
    });
  }
  return client;
}

// The old @netlify/database driver (waddler) wrapped the real Postgres
// error in its own error type whose own .message was just "Failed query:
// ... params: ...", with the actual pg error (constraint name + code, e.g.
// 23505 for a unique violation) nested in `.cause`. One call site
// (app/api/v1/assets/[id]/identifiers/route.ts) reads `err.cause?.code` to
// turn a uniqueness violation into a clean 409 instead of a bare 500.
// postgres.js throws its own PostgresError with `.code` directly on the
// error, not nested -- this shim re-nests it under `.cause` so that call
// site keeps working completely unchanged. (It also already has a
// message-text fallback, so this is defense in depth, not the only thing
// keeping that endpoint correct.)
function withCauseShim<T>(promise: Promise<T>): Promise<T> {
  return promise.catch((err) => {
    if (err instanceof Error && !(err as { cause?: unknown }).cause && typeof (err as { code?: unknown }).code === "string") {
      (err as Error & { cause?: unknown }).cause = { code: (err as { code?: string }).code, message: err.message };
    }
    throw err;
  });
}

function sqlTagImpl<T = any>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T[]> {
  return withCauseShim(getClient()(strings, ...(values as any[])) as unknown as Promise<T[]>);
}

function unsafeImpl<T = any>(query: string, params: unknown[] = []): Promise<T[]> {
  return withCauseShim(getClient().unsafe(query, params as any[]) as unknown as Promise<T[]>);
}

// For a jsonb/json column: wrap the JS value with this (and drop any
// `::jsonb` cast from the SQL text) instead of interpolating
// `JSON.stringify(value)` directly. Caught live, after the Railway
// migration, while testing the Command Center health-weights save: when a
// placeholder is immediately followed by `::jsonb` in the SQL text,
// postgres.js (unlike the old @netlify/database/waddler driver) still
// treats a plain JS string parameter as "just a string" and does not
// know it's headed for a jsonb column -- so a pre-stringified value went
// in, came back out, got stringified a second time, and the column ended
// up holding a jsonb STRING SCALAR whose contents look like JSON, not a
// real jsonb object/array. Reading it back then silently broke anything
// that expected an object or did `Array.isArray(...)` on it (it's always
// false on a string), with no thrown error to notice. `sql.json(value)`
// is postgres.js's own correct, single-encoding way to pass a JS
// value as a json/jsonb parameter, confirmed by writing then reading it
// back against a throwaway Postgres before using it here.
function jsonImpl(value: unknown) {
  return getClient().json(value as any);
}

type SqlTag = typeof sqlTagImpl & { unsafe: typeof unsafeImpl; json: typeof jsonImpl };
const sqlTag = sqlTagImpl as SqlTag;
sqlTag.unsafe = unsafeImpl;
sqlTag.json = jsonImpl;

export const db = {
  get sql() {
    return sqlTag;
  },
};

export function newId(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}
