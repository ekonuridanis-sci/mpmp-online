-- Repairs every jsonb/json column platform-wide that could have been
-- double-encoded by the Netlify -> Railway database-driver swap
-- (@netlify/database/waddler -> postgres.js, commit d508578).
--
-- Root cause (full detail in commits c1452b6, 32cdea3, b68a9e5 and
-- claude/MPMP_STEP26_Command_Center_Decision_Support_Delivery_Report.md):
-- every jsonb/json write in this codebase used
-- `${JSON.stringify(value)}` (with or without a `::jsonb` cast) inside a
-- db.sql tagged template. waddler tolerated this; postgres.js does not --
-- it sends the already-stringified value as a plain text parameter with
-- no indication it's JSON-bound, so Postgres stores it as a jsonb/json
-- STRING SCALAR (the JSON text, double-quoted and escaped, as the value
-- of a one-element "document" that is itself just a string) instead of a
-- real object/array. Nothing throws on write OR on read -- code that
-- expects an object/array (Array.isArray(...), property access, spreading
-- it) just silently gets wrong behavior.
--
-- This was first caught (and the WRITE side properly fixed, in commit
-- c1452b6) for 3 call sites during batch 12's live-testing on Railway.
-- Auditing the other ~150 db.sql call sites while scoping the next batch
-- found the exact same pattern in 13 more tables (16 more columns) going
-- all the way back to this platform's very first batches -- including
-- calculation_results.trace (every KPI calculation result) and
-- audit_logs.old_values/new_values (every audit-logged change), both
-- foundational to the whole app. All 16 of those call sites are fixed in
-- the same commit as this migration (db.sql.json(value) in place of
-- JSON.stringify(value) everywhere), so this migration's only job is to
-- repair whatever rows were already written wrong between the Railway
-- migration (Dec 3, 2026) and this fix landing.
--
-- The repair itself is the same safe, selective, idempotent pattern used
-- for the command_center_health_weights fix: `jsonb_typeof(col) =
-- 'string'` (or json_typeof for the two plain-`json`-typed columns) can
-- only ever be true for a double-encoded value -- none of these columns
-- are ever meant to legitimately hold a bare JSON string scalar as their
-- real value, so this check can never produce a false positive. The
-- column's own stored text IS the original, correctly-formed JSON (that's
-- what got double-encoded), so `(col #>> '{}')::jsonb` unwraps it back to
-- the real object/array in one step, with no data loss. A clean row
-- (jsonb_typeof <> 'string', including NULL) is left completely
-- untouched. Verified against a throwaway local Postgres seeded with
-- exactly this shape before being trusted here (both a jsonb and a json
-- column, a corrupted row and an already-clean row and a NULL row side by
-- side) -- only the genuinely corrupted row changed.
--
-- Safe to run more than once (a second run finds jsonb_typeof <> 'string'
-- everywhere and updates 0 rows) and safe to run against a database that
-- was never actually corrupted (same reason).

-- jsonb columns
UPDATE public.api_keys SET scopes = (scopes #>> '{}')::jsonb WHERE scopes IS NOT NULL AND jsonb_typeof(scopes) = 'string';
UPDATE public.api_keys SET allowed_ip_ranges = (allowed_ip_ranges #>> '{}')::jsonb WHERE allowed_ip_ranges IS NOT NULL AND jsonb_typeof(allowed_ip_ranges) = 'string';

UPDATE public.diagnostic_rules SET conditions = (conditions #>> '{}')::jsonb WHERE conditions IS NOT NULL AND jsonb_typeof(conditions) = 'string';

UPDATE public.diagnostic_results SET matched_alert_ids = (matched_alert_ids #>> '{}')::jsonb WHERE matched_alert_ids IS NOT NULL AND jsonb_typeof(matched_alert_ids) = 'string';
UPDATE public.diagnostic_results SET matched_conditions = (matched_conditions #>> '{}')::jsonb WHERE matched_conditions IS NOT NULL AND jsonb_typeof(matched_conditions) = 'string';

UPDATE public.machine_events SET data = (data #>> '{}')::jsonb WHERE data IS NOT NULL AND jsonb_typeof(data) = 'string';

UPDATE public.alert_notification_rules SET recipients = (recipients #>> '{}')::jsonb WHERE recipients IS NOT NULL AND jsonb_typeof(recipients) = 'string';

UPDATE public.report_archives SET content = (content #>> '{}')::jsonb WHERE content IS NOT NULL AND jsonb_typeof(content) = 'string';

UPDATE public.report_schedules SET recipients = (recipients #>> '{}')::jsonb WHERE recipients IS NOT NULL AND jsonb_typeof(recipients) = 'string';

UPDATE public.analytics_results SET payload = (payload #>> '{}')::jsonb WHERE payload IS NOT NULL AND jsonb_typeof(payload) = 'string';
UPDATE public.analytics_results SET source_reference = (source_reference #>> '{}')::jsonb WHERE source_reference IS NOT NULL AND jsonb_typeof(source_reference) = 'string';

UPDATE public.analytics_opportunities SET details = (details #>> '{}')::jsonb WHERE details IS NOT NULL AND jsonb_typeof(details) = 'string';

UPDATE public.analytics_optimization_recommendations SET estimated_impact = (estimated_impact #>> '{}')::jsonb WHERE estimated_impact IS NOT NULL AND jsonb_typeof(estimated_impact) = 'string';

UPDATE public.analytics_scenarios SET overrides = (overrides #>> '{}')::jsonb WHERE overrides IS NOT NULL AND jsonb_typeof(overrides) = 'string';
UPDATE public.analytics_scenarios SET trace = (trace #>> '{}')::jsonb WHERE trace IS NOT NULL AND jsonb_typeof(trace) = 'string';

UPDATE public.historian_measurements SET validation_checks = (validation_checks #>> '{}')::jsonb WHERE validation_checks IS NOT NULL AND jsonb_typeof(validation_checks) = 'string';

UPDATE public.data_quality_scores SET dimension_scores = (dimension_scores #>> '{}')::jsonb WHERE dimension_scores IS NOT NULL AND jsonb_typeof(dimension_scores) = 'string';

UPDATE public.command_center_health_weights SET weights = (weights #>> '{}')::jsonb WHERE weights IS NOT NULL AND jsonb_typeof(weights) = 'string';

-- plain `json`-typed columns (same corruption, different cast/typeof fn)
UPDATE public.audit_logs SET old_values = (old_values #>> '{}')::json WHERE old_values IS NOT NULL AND json_typeof(old_values) = 'string';
UPDATE public.audit_logs SET new_values = (new_values #>> '{}')::json WHERE new_values IS NOT NULL AND json_typeof(new_values) = 'string';

UPDATE public.calculation_results SET trace = (trace #>> '{}')::json WHERE trace IS NOT NULL AND json_typeof(trace) = 'string';
