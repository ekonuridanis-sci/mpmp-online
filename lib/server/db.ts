import { getDatabase, type DatabaseConnection } from "@netlify/database";

// Netlify Database reads NETLIFY_DB_URL automatically at runtime once
// @netlify/database is provisioned. For local dev / Lambda-compatibility
// mode (no auto-configured connection), fall back to an explicit
// connection string so `getDatabase({ connectionString })` is used instead.
//
// The connection is created lazily (on first use) rather than at module
// load time: Next.js's build-time "collect page data" step imports every
// route module just to inspect it, and an eager getDatabase() call would
// throw MissingDatabaseConnectionError during that step since no database
// env var is set in the build environment.
let cached: DatabaseConnection | null = null;

function connection(): DatabaseConnection {
  if (!cached) {
    const connectionString = process.env.NETLIFY_DB_URL || process.env.DATABASE_URL;
    cached = connectionString ? getDatabase({ connectionString }) : getDatabase();
  }
  return cached;
}

export const db = {
  get sql() {
    return connection().sql;
  },
  get pool() {
    return connection().pool;
  },
};

export function newId(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}
