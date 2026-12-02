-- Batch 11: Historian & Data Quality (foundation).
--
-- Ports the first, highest-value slice of the original's STEP14
-- "Centralized Data Warehouse, Industrial Historian & Data Quality
-- Management" module (claude/MPMP_STEP14_Delivery_Report.md). The
-- original is enormous (raw+validated historian fed by 3 adapters, a
-- 13-check/7-dimension Data Quality Engine, a non-summable-parameter-safe
-- Aggregation Engine, Ingestion Management, a curated query layer, a
-- Data Reconciliation Engine, a 20-table dimensional warehouse with a
-- full ETL/ELT pipeline framework, a graph-walk Lineage service, a
-- never-mutate-in-place Correction workflow, and schedule-free
-- Retention/Archiving). The original Python source does not exist in
-- this checkout, so the STEP14 report is the only design reference.
--
-- This batch deliberately ports ONLY the Historian + Data Quality +
-- Aggregation core, mirroring the original's own Phase A scope, and
-- defers everything else to a possible future batch. Full disclosure:
--
-- 1. No curated-data query layer, no Data Reconciliation Engine (this
--    ported platform has no redundant/multi-source readings to
--    reconcile -- data_sources/data_tags are a registry only, per
--    20261202070000's own documented decision; reconciliation would have
--    nothing real to resolve).
-- 2. No dimensional warehouse (no dim_date/dim_time, no fact tables, no
--    ETL/ELT pipeline framework). A large, separate undertaking on its
--    own; left for a future batch if wanted.
-- 3. No Data Lineage service, no Historical Data Correction workflow, no
--    Data Retention/Archiving.
-- 4. Two adapters instead of the original's three: MEASUREMENT (sync from
--    the existing measurements/measurement_batches tables -- this
--    platform's real "manual/import" data entry path) and MANUAL (a
--    direct historian entry, optionally citing a registered data_tag --
--    this platform's stand-in for an "IoT" adapter, since there is no
--    live ingestion pipeline per 20261202070000's own decision). Unlike
--    the original's Phase A (which left its manual/import adapter
--    unwired until Phase B), the MEASUREMENT sync is wired from day one
--    here -- there is no phased-delivery reason to repeat that gap.
-- 5. 5 of the original's 13 quality checks implemented: RANGE_CHECK,
--    MISSING_VALUE, STALE_DATA, DUPLICATE_VALUE, RATE_OF_CHANGE. The
--    other 8 (e.g. CALCULATION_INCONSISTENCY, CROSS_SOURCE_MISMATCH,
--    unit-mismatch, schema-drift checks) are not implemented -- there is
--    no multi-source data to cross-check against in this platform, and
--    unit handling is already centralized through the existing
--    `units`/`value_normalized` machinery.
-- 6. 4 scoring dimensions (completeness, validity, timeliness,
--    consistency) instead of the original's stated 7 -- the original
--    source naming its other 3 dimensions does not exist in this
--    checkout, so 4 commonly-meaningful, independently-computable
--    dimensions were chosen rather than guessing the other 3 names.
--    Same discipline as the original: a dimension's score is NULL (not
--    0/100) when unscoreable, weights renormalize across only the
--    scorable dimensions, and a new compute never mutates an old score's
--    number -- only `is_latest` flips (append-only, matching
--    `historian_measurements`' own never-mutate-the-value-columns rule).
-- 7. `historian_aggregates` is an upsert (one row per machine+parameter+
--    bucket+method), matching the original's own documented departure
--    from `historian_measurements`' append-only discipline -- disclosed
--    explicitly there too so it doesn't look like a contradiction here.
-- 8. The non-summable-parameter guard is a new explicit
--    `parameter_definitions.is_cumulative` boolean (added by this
--    migration) rather than inferring summability from a parameter's
--    name or category -- SUM is only permitted when a parameter is
--    explicitly flagged cumulative (seeded true for fuel_consumption,
--    steam_production, feedwater_flow; false by default for every other
--    existing parameter, including every temperature/pressure/dryness-
--    fraction/percentage parameter).
-- 9. Only 2 new permissions (historian.view, historian.manage) instead of
--    a granular per-feature set -- historian.manage covers ingesting
--    readings, running quality checks, computing scores/aggregates, and
--    managing quality rules.
-- 10. No Ingestion Management surface (sync logs, lateness, retry
--     tracking) -- data_sources has no live polling connection to
--     produce real sync-log rows (same reasoning as #1).

ALTER TABLE public.parameter_definitions
  ADD COLUMN is_cumulative boolean NOT NULL DEFAULT false;

UPDATE public.parameter_definitions
  SET is_cumulative = true
  WHERE code IN ('fuel_consumption', 'steam_production', 'feedwater_flow');

CREATE TABLE public.historian_measurements (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    machine_id uuid NOT NULL REFERENCES public.machines(id),
    parameter_definition_id uuid NOT NULL REFERENCES public.parameter_definitions(id),
    data_tag_id uuid REFERENCES public.data_tags(id),
    source_type character varying(20) NOT NULL,
    source_measurement_id uuid REFERENCES public.measurements(id),
    recorded_at timestamp with time zone NOT NULL,
    raw_value numeric(20,6),
    raw_unit_id uuid REFERENCES public.units(id),
    quality_status character varying(20) NOT NULL DEFAULT 'UNDER_REVIEW',
    validation_checks jsonb NOT NULL DEFAULT '[]'::jsonb,
    checked_at timestamp with time zone,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    CONSTRAINT chk_historian_source_type CHECK (source_type IN ('MEASUREMENT', 'MANUAL'))
);
CREATE INDEX idx_historian_measurements_lookup ON public.historian_measurements (machine_id, parameter_definition_id, recorded_at DESC);
CREATE INDEX idx_historian_measurements_quality ON public.historian_measurements (quality_status);
-- Idempotent sync: a given source measurement is ingested into the
-- historian at most once.
CREATE UNIQUE INDEX uq_historian_source_measurement ON public.historian_measurements (source_measurement_id) WHERE source_measurement_id IS NOT NULL;

CREATE TABLE public.data_quality_rules (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid REFERENCES public.organizations(id),
    machine_type_id uuid REFERENCES public.machine_types(id),
    parameter_definition_id uuid REFERENCES public.parameter_definitions(id),
    check_type character varying(30) NOT NULL,
    threshold_value numeric(20,6),
    is_active boolean NOT NULL DEFAULT true,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    CONSTRAINT chk_data_quality_check_type CHECK (check_type IN ('RANGE_CHECK', 'MISSING_VALUE', 'STALE_DATA', 'DUPLICATE_VALUE', 'RATE_OF_CHANGE'))
);
CREATE INDEX idx_data_quality_rules_active ON public.data_quality_rules (is_active);

CREATE TABLE public.data_quality_scores (
    id uuid NOT NULL PRIMARY KEY,
    machine_id uuid NOT NULL REFERENCES public.machines(id),
    period_start timestamp with time zone NOT NULL,
    period_end timestamp with time zone NOT NULL,
    overall_score numeric(5,2),
    dimension_scores jsonb NOT NULL,
    status character varying(20) NOT NULL,
    is_latest boolean NOT NULL DEFAULT true,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    CONSTRAINT chk_data_quality_score_status CHECK (status IN ('SCORED', 'INSUFFICIENT_DATA'))
);
CREATE INDEX idx_data_quality_scores_machine ON public.data_quality_scores (machine_id, is_latest);

CREATE TABLE public.historian_aggregates (
    id uuid NOT NULL PRIMARY KEY,
    machine_id uuid NOT NULL REFERENCES public.machines(id),
    parameter_definition_id uuid NOT NULL REFERENCES public.parameter_definitions(id),
    bucket_start timestamp with time zone NOT NULL,
    bucket_size character varying(10) NOT NULL,
    method character varying(10) NOT NULL,
    value numeric(20,6) NOT NULL,
    sample_count integer NOT NULL,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT chk_historian_aggregate_bucket_size CHECK (bucket_size IN ('HOUR', 'DAY')),
    CONSTRAINT chk_historian_aggregate_method CHECK (method IN ('AVG', 'MIN', 'MAX', 'SUM', 'LAST')),
    CONSTRAINT uq_historian_aggregate UNIQUE (machine_id, parameter_definition_id, bucket_start, bucket_size, method)
);

INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES
  ('a1b2c3d4-1111-4a5b-8c6d-7e8f9a0b1c01', 'historian.view', 'historian', 'view', now(), now(), NULL, NULL),
  ('a1b2c3d4-1111-4a5b-8c6d-7e8f9a0b1c02', 'historian.manage', 'historian', 'manage', now(), now(), NULL, NULL);

-- historian.view: all 6 roles.
INSERT INTO public.role_permissions (role_id, permission_id) VALUES
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'a1b2c3d4-1111-4a5b-8c6d-7e8f9a0b1c01'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'a1b2c3d4-1111-4a5b-8c6d-7e8f9a0b1c01'),
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'a1b2c3d4-1111-4a5b-8c6d-7e8f9a0b1c01'),
  ('3e07c030-3be2-41db-bfc3-3903227acc2e', 'a1b2c3d4-1111-4a5b-8c6d-7e8f9a0b1c01'),
  ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', 'a1b2c3d4-1111-4a5b-8c6d-7e8f9a0b1c01'),
  ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', 'a1b2c3d4-1111-4a5b-8c6d-7e8f9a0b1c01'),
  -- historian.manage: SUPER_ADMIN/ORG_ADMIN/ENGINEER.
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'a1b2c3d4-1111-4a5b-8c6d-7e8f9a0b1c02'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'a1b2c3d4-1111-4a5b-8c6d-7e8f9a0b1c02'),
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'a1b2c3d4-1111-4a5b-8c6d-7e8f9a0b1c02');
