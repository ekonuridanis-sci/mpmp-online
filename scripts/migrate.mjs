#!/usr/bin/env node
// Applies every *.sql file under db/migrations, in filename order, that
// hasn't been applied yet -- tracked in a `_migrations` table.
//
// Netlify used to auto-apply files under what was netlify/database/migrations
// on every deploy, using its own migration runner. Railway has no built-in
// equivalent, so this script reproduces the same "migrations always catch
// up automatically on deploy" behavior: it's chained into `npm start` (see
// package.json), so it runs once at the start of every deploy, before the
// Next.js server starts accepting traffic. It's also safe to run by hand
// (`npm run migrate`) -- for example, once, against a brand-new empty
// Railway Postgres database, to apply the full history from scratch.
import postgres from "postgres";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(__dirname, "..", "db", "migrations");

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is not set -- cannot run migrations.");
  process.exit(1);
}

const sql = postgres(connectionString, { ssl: "prefer" });

async function main() {
  await sql`
    CREATE TABLE IF NOT EXISTS public._migrations (
      filename text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `;

  const appliedRows = await sql`SELECT filename FROM public._migrations`;
  const applied = new Set(appliedRows.map((r) => r.filename));
  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  let appliedCount = 0;
  for (const file of files) {
    if (applied.has(file)) continue;
    const text = readFileSync(join(migrationsDir, file), "utf8");
    console.log(`Applying migration: ${file}`);
    await sql.begin(async (tx) => {
      // The very first migration (a pg_dump-style schema export) runs
      // `SELECT pg_catalog.set_config('search_path', '', false)` --
      // deliberate on pg_dump's part, since everything after it in that
      // same file is already schema-qualified (`public.table_name`). The
      // `false` makes it session-scoped, not transaction-local, so it
      // outlives that file's own COMMIT. Later, hand-written migrations
      // use bare, unqualified names (`CREATE TABLE performance_targets`,
      // not `public.performance_targets`), which only resolve correctly
      // with `public` on the search_path. Netlify's own migration runner
      // never surfaced this, apparently by not reusing one session
      // across files; this runner does reuse a pooled connection, so
      // without resetting it here, the second kind of migration fails
      // partway through the run with "no schema has been selected to
      // create in" -- caught and fixed while first testing this runner
      // end-to-end against a throwaway local Postgres, before ever
      // pointing it at the real Railway database.
      await tx.unsafe("SET search_path TO public;");
      // .unsafe() uses the simple query protocol, which (unlike the
      // extended/prepared protocol the tagged-template form uses) allows
      // a file to contain multiple semicolon-separated statements.
      await tx.unsafe(text);
      await tx`INSERT INTO public._migrations (filename) VALUES (${file})`;
    });
    appliedCount++;
  }

  console.log(appliedCount === 0 ? "No pending migrations." : `Applied ${appliedCount} migration(s).`);
  await sql.end();
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exitCode = 1;
  sql.end().finally(() => process.exit(1));
});
