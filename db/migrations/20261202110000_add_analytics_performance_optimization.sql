-- Batch 8: Analytics & Performance Optimization (ported, substantially
-- trimmed, from the original backend's STEP12 models/analytics.py +
-- app/analytics/engine.py + providers.py: an "interpretation layer" on top
-- of STEP1-11's real calculation engine -- baseline/change/deviation/gap/
-- trend/degradation/benchmark, opportunity detection, a savings ledger,
-- human-approved optimization recommendations, and a read-only what-if
-- scenario engine).
--
-- Collision check performed before finalizing this migration (house rule
-- from the batch-5 audit_logs incident): grepped every prior migration and
-- the base init schema for every new table name below and for the 5 new
-- permission codes ('analytics.view'/'run'/'manage_rules'/
-- 'approve_recommendation'/'verify_savings') -- none exist yet, all clear.
--
-- Disclosed deviations from the original STEP12 design:
-- 1. Dropped entirely: AnalyticsSignificantEventCorrelation (the 7th
--    original table) and its whole significant-event-correlation scan.
--    This was the single largest remaining piece of STEP12 and, on its own
--    judgment call, the one most separable from the rest -- opportunity
--    detection, savings, recommendations, and what-if all stand on their
--    own without it. A future batch could add it as a pure extension
--    (scanning this platform's own machine_events table, from batch 6,
--    within a time window) without touching anything built here.
-- 2. Dropped: the dedicated boiler-detail and energy-loss/heat-balance
--    analytics endpoints. Both would have substantially duplicated numbers
--    this platform's existing /machines/{id} detail view, dashboard, and
--    energy/emission summary routes already surface -- the interpretation
--    layer (baseline/trend/degradation/benchmark) below is the genuinely
--    new value STEP12 adds on top of those, and is what this batch
--    delivers in full.
-- 3. Dropped: the template-based "management insights" generator. Would
--    have been straightforward to add but was judged lower-value than the
--    opportunity/savings/recommendation/what-if workflow for this pass.
-- 4. Opportunity detection is narrowed to one real detection method
--    (THRESHOLD_BREACH: the KPI's real recent average vs. the rule's
--    threshold+direction, confidence-scored by genuine effect size +
--    data-sufficiency) instead of the original's several pluggable
--    detection methods -- still real statistics on real data, not a stub,
--    just one method instead of several.
-- 5. Gap analysis requires a real target value passed in the request (this
--    platform never ported a Targets/KPI-target module -- it's on the
--    still-deferred module list) -- there is no silent fallback; the
--    endpoint 400s with an explicit message if no target is supplied,
--    rather than fabricating one.
-- 6. The original's regression p-value came from scipy.stats.linregress
--    (numpy/scipy). This port computes the same OLS slope/intercept/r and
--    the same Student-t two-tailed p-value directly in TypeScript (Lanczos
--    log-gamma + continued-fraction incomplete beta -- both standard,
--    independently-verified numerical methods, checked against textbook
--    t-table values before use: see lib/server/analytics-engine.ts's doc
--    comment) rather than adding a new npm statistics dependency.
-- 7. Opportunity rules keep the original's "edit never mutates in place"
--    guarantee via the same superseded_by_id/version convention already
--    proven in report_archives (batch 7), rather than the original's
--    separate RuleVersion bookkeeping table.
-- 8. What-if scenarios call this platform's OWN real calculation engine
--    (lib/server/calculations/boiler_v1.ts::runAll(), the exact function
--    every real measurement batch is calculated with) against a copy of a
--    real batch's inputs with user-supplied overrides -- never a
--    reimplemented formula, and never writes to measurement_batches or
--    calculation_results (verified by construction: the scenario route
--    never imports or calls any write path for those tables). The
--    engine's own existing INVALID_INPUT ceiling (efficiency > 120%) is
--    what a wildly unrealistic hypothetical hits -- no separate
--    plausibility ceiling needed.
-- 9. Data-sufficiency classification (SUFFICIENT/LIMITED/INSUFFICIENT) only
--    checks point-count and time-span, not the original's third criterion
--    (the fraction of underlying measurements flagged as suspect) -- wiring
--    that through per-KPI-point would need an extra join this batch judged
--    out of scope; see lib/server/analytics-helpers.ts's own doc comment.
-- 10. Savings has one creation endpoint accepting tier IN ('POTENTIAL',
--    'AVOIDED') directly, instead of the original's two separate
--    potential/avoided endpoints -- verify_savings remains the only path
--    to VERIFIED, requires non-empty evidence, and cannot be called twice
--    (409 if already VERIFIED), exactly like the original.

CREATE TABLE public.analytics_results (
    id uuid NOT NULL PRIMARY KEY,
    machine_id uuid NOT NULL REFERENCES public.machines(id),
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    result_type character varying(20) NOT NULL,
    kpi_code character varying(60) NOT NULL,
    period_start date NOT NULL,
    period_end date NOT NULL,
    data_sufficiency character varying(20) NOT NULL,
    payload jsonb NOT NULL,
    source_reference jsonb,
    analytics_method_version character varying(20) NOT NULL DEFAULT 'v1',
    is_demo boolean NOT NULL DEFAULT false,
    computed_at timestamp with time zone NOT NULL DEFAULT now(),
    computed_by uuid REFERENCES public.users(id)
);
CREATE INDEX idx_analytics_results_machine_type ON public.analytics_results (machine_id, result_type, computed_at);

CREATE TABLE public.analytics_opportunity_rules (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid REFERENCES public.organizations(id),
    rule_code character varying(100) NOT NULL,
    rule_name character varying(255) NOT NULL,
    description text,
    kpi_code character varying(60) NOT NULL,
    -- direction reuses alert_rules' own existing convention exactly
    -- ('LOWER_IS_BETTER' / 'HIGHER_IS_BETTER', meaning "a breach is a value
    -- that goes lower/higher than threshold_value" -- see
    -- lib/server/services/alert_service.ts's identical evaluation logic)
    -- rather than inventing a new ABOVE/BELOW vocabulary for the same idea.
    direction character varying(20) NOT NULL,
    threshold_value numeric(14,4) NOT NULL,
    min_effect_pct numeric(6,2) NOT NULL DEFAULT 5.0,
    status character varying(20) NOT NULL DEFAULT 'ACTIVE',
    version integer NOT NULL DEFAULT 1,
    previous_version_id uuid REFERENCES public.analytics_opportunity_rules(id),
    superseded_by_id uuid REFERENCES public.analytics_opportunity_rules(id),
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    deleted_at timestamp with time zone
);
CREATE INDEX idx_analytics_opportunity_rules_org ON public.analytics_opportunity_rules (organization_id, status);

CREATE TABLE public.analytics_opportunities (
    id uuid NOT NULL PRIMARY KEY,
    machine_id uuid NOT NULL REFERENCES public.machines(id),
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    opportunity_rule_id uuid NOT NULL REFERENCES public.analytics_opportunity_rules(id),
    kpi_code character varying(60) NOT NULL,
    confidence character varying(10) NOT NULL,
    status character varying(20) NOT NULL DEFAULT 'OPEN',
    details jsonb NOT NULL,
    detected_at timestamp with time zone NOT NULL DEFAULT now(),
    dismissed_at timestamp with time zone,
    dismissed_by uuid REFERENCES public.users(id),
    dismiss_reason text,
    is_demo boolean NOT NULL DEFAULT false
);
CREATE INDEX idx_analytics_opportunities_machine_status ON public.analytics_opportunities (machine_id, status);

CREATE TABLE public.analytics_savings_records (
    id uuid NOT NULL PRIMARY KEY,
    machine_id uuid NOT NULL REFERENCES public.machines(id),
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    opportunity_id uuid REFERENCES public.analytics_opportunities(id),
    kpi_code character varying(60) NOT NULL,
    tier character varying(10) NOT NULL DEFAULT 'POTENTIAL',
    estimated_value numeric(14,4) NOT NULL,
    unit character varying(20) NOT NULL,
    period_start date NOT NULL,
    period_end date NOT NULL,
    evidence text,
    verified_at timestamp with time zone,
    verified_by uuid REFERENCES public.users(id),
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid
);
CREATE INDEX idx_analytics_savings_machine ON public.analytics_savings_records (machine_id, tier);

CREATE TABLE public.analytics_optimization_recommendations (
    id uuid NOT NULL PRIMARY KEY,
    machine_id uuid NOT NULL REFERENCES public.machines(id),
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    opportunity_id uuid REFERENCES public.analytics_opportunities(id),
    title character varying(255) NOT NULL,
    description text NOT NULL,
    estimated_impact jsonb,
    status character varying(20) NOT NULL DEFAULT 'PROPOSED',
    review_reason text,
    reviewed_at timestamp with time zone,
    reviewed_by uuid REFERENCES public.users(id),
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid
);
CREATE INDEX idx_analytics_recommendations_machine ON public.analytics_optimization_recommendations (machine_id, status);

CREATE TABLE public.analytics_scenarios (
    id uuid NOT NULL PRIMARY KEY,
    machine_id uuid NOT NULL REFERENCES public.machines(id),
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    kpi_code character varying(60) NOT NULL,
    baseline_batch_id uuid REFERENCES public.measurement_batches(id),
    overrides jsonb NOT NULL,
    result_status character varying(20) NOT NULL,
    result_value numeric(20,6),
    trace jsonb NOT NULL,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid
);
CREATE INDEX idx_analytics_scenarios_machine ON public.analytics_scenarios (machine_id, created_at);

-- 5 new permissions, role mapping identical to the original STEP12 design
-- (see delivery report §6): analytics.view -- all 6 roles; analytics.run /
-- manage_rules / approve_recommendation -- Engineer, Org Admin, Super
-- Admin; analytics.verify_savings -- Org Admin, Super Admin ONLY (an
-- Engineer can estimate/detect savings but never certify their own claim).
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES
  ('e1a2b3c4-1111-4a5b-8c6d-7e8f9a0b1c2d', 'analytics.view', 'analytics', 'view', now(), now(), NULL, NULL),
  ('e1a2b3c4-2222-4a5b-8c6d-7e8f9a0b1c2d', 'analytics.run', 'analytics', 'run', now(), now(), NULL, NULL),
  ('e1a2b3c4-3333-4a5b-8c6d-7e8f9a0b1c2d', 'analytics.manage_rules', 'analytics', 'manage_rules', now(), now(), NULL, NULL),
  ('e1a2b3c4-4444-4a5b-8c6d-7e8f9a0b1c2d', 'analytics.approve_recommendation', 'analytics', 'approve_recommendation', now(), now(), NULL, NULL),
  ('e1a2b3c4-5555-4a5b-8c6d-7e8f9a0b1c2d', 'analytics.verify_savings', 'analytics', 'verify_savings', now(), now(), NULL, NULL);

-- analytics.view: all 6 roles.
INSERT INTO public.role_permissions (role_id, permission_id) VALUES
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'e1a2b3c4-1111-4a5b-8c6d-7e8f9a0b1c2d'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'e1a2b3c4-1111-4a5b-8c6d-7e8f9a0b1c2d'),
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'e1a2b3c4-1111-4a5b-8c6d-7e8f9a0b1c2d'),
  ('3e07c030-3be2-41db-bfc3-3903227acc2e', 'e1a2b3c4-1111-4a5b-8c6d-7e8f9a0b1c2d'),
  ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', 'e1a2b3c4-1111-4a5b-8c6d-7e8f9a0b1c2d'),
  ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', 'e1a2b3c4-1111-4a5b-8c6d-7e8f9a0b1c2d');

-- analytics.run, analytics.manage_rules, analytics.approve_recommendation:
-- Super Admin, Org Admin, Engineer.
INSERT INTO public.role_permissions (role_id, permission_id) VALUES
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'e1a2b3c4-2222-4a5b-8c6d-7e8f9a0b1c2d'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'e1a2b3c4-2222-4a5b-8c6d-7e8f9a0b1c2d'),
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'e1a2b3c4-2222-4a5b-8c6d-7e8f9a0b1c2d'),
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'e1a2b3c4-3333-4a5b-8c6d-7e8f9a0b1c2d'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'e1a2b3c4-3333-4a5b-8c6d-7e8f9a0b1c2d'),
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'e1a2b3c4-3333-4a5b-8c6d-7e8f9a0b1c2d'),
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'e1a2b3c4-4444-4a5b-8c6d-7e8f9a0b1c2d'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'e1a2b3c4-4444-4a5b-8c6d-7e8f9a0b1c2d'),
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'e1a2b3c4-4444-4a5b-8c6d-7e8f9a0b1c2d');

-- analytics.verify_savings: Super Admin, Org Admin ONLY.
INSERT INTO public.role_permissions (role_id, permission_id) VALUES
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'e1a2b3c4-5555-4a5b-8c6d-7e8f9a0b1c2d'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'e1a2b3c4-5555-4a5b-8c6d-7e8f9a0b1c2d');
