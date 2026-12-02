-- Targets & KPI Performance Status (batch 9) -- ports the "Targets and
-- baselines" module documented in claude/MPMP_Dashboard_Reference.md
-- (STEP4, sections 5-6) and claude/MPMP_Dashboard_API_Reference.md
-- ("Targets and baselines"), which this sandbox's own project docs are
-- the sole surviving source for (the original Python source for this
-- pre-STEP4 module is not present in the checkout, same situation as
-- batch 8's STEP12 port).
--
-- Disclosed deviations from the documented design:
--
-- 1. No new permissions are added. The reference docs state plainly:
--    "every dashboard route requires... machine.read; setting a target or
--    a baseline... require machine.write" -- both permissions already
--    exist in the base schema and are reused verbatim.
--
-- 2. performance_targets uses an explicit scope_type column
--    (MACHINE/SITE/MACHINE_TYPE/ORGANIZATION) plus three nullable scope
--    FKs, rather than inferring the scope level from which single FK
--    happens to be non-null. This is the same disambiguation pattern
--    report_definitions already uses for ORGANIZATION/MACHINE scope
--    (batch 7) -- not a new idea, just applied to a 4-level hierarchy.
--    organization_id is always set (the owning org for RBAC scoping,
--    independent of scope_type); when scope_type = ORGANIZATION no
--    further scope id is needed since organization_id already names it.
--
-- 3. performance_targets supports a direct PATCH (edit in place), not a
--    versioned "new row, mark old superseded" flow -- the documented
--    STEP1 blueprint lists a plain `PATCH /api/v1/targets/{id}`, and
--    unlike analytics_opportunity_rules (batch 8) there is no documented
--    requirement that a target's history be preserved. Deleting a target
--    soft-deletes (deleted_at), the same convention every other
--    soft-deletable table in this schema uses.
--
-- 4. performance_baselines are never UPDATEd or soft-deleted after
--    creation -- "baselines are created locked... a reference that
--    follows the data cannot show drift." The "explicit act" of changing
--    one is simply creating a new baseline row for the same
--    (machine_id, definition_code); the resolver (lib/server/
--    targets-helpers.ts::resolveBaseline) always reads the most recently
--    created row, so old rows remain as an honest, immutable audit trail
--    without needing a superseded_by_id chain.
--
-- 5. The deviation threshold columns (excellent_deviation_pct,
--    warning_deviation_pct, critical_deviation_pct) are applied as
--    absolute-unit thresholds directly against (actual - target) -- not
--    as a percentage-of-target computation -- which is what the
--    reference doc's own worked example requires: target=86,
--    warning_deviation_pct=2, critical_deviation_pct=5, actual=83.627
--    (variance -2.373) resolves to status WARNING, which only holds if
--    the thresholds are read as raw unit deltas (here, percentage
--    points) rather than as a percentage of the target value. The "_pct"
--    suffix is kept only because the reference doc's own JSON sample
--    uses it; the real behavior is documented here and in
--    lib/server/targets-engine.ts.
--
-- 6. variance_absolute is always (actual - target), regardless of
--    direction -- never flipped to read as "positive = good". Direction
--    is used only to decide which side of that number is good, for
--    status classification (lib/server/targets-engine.ts::
--    computeKpiStatus). This keeps the raw number unambiguous and
--    independently checkable against the two inputs it came from.
--
-- 7. The original's per-KPI aggregation methodology (SUM/RATIO/RATE/MEAN,
--    documented in section 4 of the Dashboard Reference) is NOT
--    reproduced here -- this inherits the same simple-period-average
--    aggregation (lib/server/analytics-helpers.ts::fetchPeriodAverage)
--    batch 8 already established and disclosed. A ratio KPI's period
--    value is therefore a mean of per-batch values here, not recomputed
--    from summed numerator/denominator as the original's RATIO method
--    would. Carried forward, not reintroduced.
--
-- 8. This batch deliberately does NOT modify the existing dashboard
--    route/page (an earlier, already-shipped batch) to inject resolved
--    target/status data into its KPI cards -- that is exactly the kind
--    of cross-module edit the project's own STEP21 finalization report
--    explicitly flags as risky ("no fix may break another module"). The
--    KPI status resolution this batch builds is instead surfaced as its
--    own new, dedicated endpoint/page/card, additive only.
--
-- 9. One small, deliberate cross-batch integration IS made: the batch-8
--    Analytics "Gap" endpoint (app/api/v1/analytics/machines/[id]/gap/
--    route.ts), which previously required an explicit target_value on
--    every call because no Targets module existed yet, now auto-resolves
--    a configured target via lib/server/targets-helpers.ts::resolveTarget
--    when target_value is omitted -- an explicit caller-supplied
--    target_value still always wins. This directly closes the gap batch
--    8's own delivery report disclosed. No other batch-8 file's business
--    logic is touched; only MachineLite (analytics-helpers.ts) gains an
--    additive site_id column needed for SITE-level target resolution.
--
-- 10. "Suggest a baseline from historical data" (POST /baselines/suggest
--    in the STEP1 blueprint) computes a PERIOD_AVERAGE over a caller-
--    chosen period preset, reusing fetchKpiSeries verbatim, and returns
--    the suggestion WITHOUT persisting it -- the caller must POST
--    /baselines separately to actually save it, so a baseline is never
--    created by a read-only preview call.

CREATE TABLE performance_targets (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id),
  scope_type character varying(20) NOT NULL,
  machine_id uuid REFERENCES machines(id),
  site_id uuid REFERENCES sites(id),
  machine_type_id uuid REFERENCES machine_types(id),
  definition_code character varying(60) NOT NULL,
  target_value numeric(14,4) NOT NULL,
  unit_label character varying(20),
  direction character varying(20) NOT NULL,
  excellent_deviation_pct numeric(6,2) NOT NULL,
  warning_deviation_pct numeric(6,2) NOT NULL,
  critical_deviation_pct numeric(6,2) NOT NULL,
  effective_from date NOT NULL,
  source character varying(255),
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  created_by uuid,
  updated_by uuid,
  deleted_at timestamptz
);

CREATE INDEX idx_performance_targets_resolution
  ON performance_targets (definition_code, scope_type, machine_id, site_id, machine_type_id, organization_id)
  WHERE deleted_at IS NULL;

CREATE TABLE performance_baselines (
  id uuid PRIMARY KEY,
  machine_id uuid NOT NULL REFERENCES machines(id),
  organization_id uuid NOT NULL REFERENCES organizations(id),
  definition_code character varying(60) NOT NULL,
  baseline_value numeric(14,4) NOT NULL,
  unit_label character varying(20),
  period_start date NOT NULL,
  period_end date NOT NULL,
  method character varying(20) NOT NULL DEFAULT 'PERIOD_AVERAGE',
  sample_count integer NOT NULL,
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL,
  created_by uuid
);

CREATE INDEX idx_performance_baselines_machine_kpi
  ON performance_baselines (machine_id, definition_code, created_at DESC);
