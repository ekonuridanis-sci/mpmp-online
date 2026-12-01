-- Third reference/operational batch: Condition Rules, Failure Codes/
-- Events, Maintenance Recommendations and Manual Overrides. Alert Rules
-- is NOT in this migration -- its table already exists from the initial
-- migration (the trimmed STEP4-legacy shape: code/name/kpi_code/direction/
-- warning_threshold/critical_threshold/is_active/is_demo, no rule_type or
-- versioning columns), so it only needed route handlers.
--
-- Deliberate simplifications vs. the original Python models (disclosed):
-- - condition_rules drops operating_regime_id and the alert_rule_id
--   back-link: this ported platform has no `operating_regimes` table and
--   no versioned STEP7 alert_rules, so a condition rule here is a
--   standalone threshold definition, not wired into an automatic
--   alert-raising pipeline.
-- - maintenance_recommendations drops every AI/ML evidence FK
--   (maintenance_prediction_id, rul_prediction_id, ml_anomaly_result_id,
--   diagnostic_id, maintenance_schedule_id, condition_assessment_id,
--   alert_id) and the whole condition-assessment scoring engine that
--   would normally generate rows here automatically -- that engine
--   (ConditionParameter/MachineCriticalityAssessment/OperatingRegime/
--   SensorHealth/ConditionIndicator/ConditionAssessment/
--   ConditionScoreComponent, 7 more tables) is out of scope for this
--   batch. Recommendations are created manually here (a new, undocumented-
--   in-the-original POST endpoint) rather than only by that engine.
-- - manual_overrides is a standalone decision record: creating one does
--   NOT back-write a `quality_status` flag onto a real Measurement row
--   (this ported measurements table has no such column), so it is a
--   logged override decision, not a live data-pipeline hook.
-- - failure_events drops root_cause_category_id and downtime_id (no
--   root_cause_categories / machine_downtime tables in this ported schema).

CREATE TABLE public.condition_rules (
    id uuid NOT NULL PRIMARY KEY,
    code character varying(100) NOT NULL UNIQUE,
    name character varying(255) NOT NULL,
    machine_type_id uuid NOT NULL REFERENCES public.machine_types(id),
    target_code character varying(150) NOT NULL,
    rule_type character varying(20) NOT NULL,
    warning_threshold numeric(24,8),
    critical_threshold numeric(24,8),
    resulting_status character varying(30) NOT NULL,
    alert_severity character varying(20) NOT NULL,
    is_enabled boolean NOT NULL DEFAULT true,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    deleted_at timestamp with time zone
);

CREATE TABLE public.failure_codes (
    id uuid NOT NULL PRIMARY KEY,
    code character varying(50) NOT NULL UNIQUE,
    category character varying(100) NOT NULL,
    description text,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    deleted_at timestamp with time zone
);

CREATE TABLE public.failure_events (
    id uuid NOT NULL PRIMARY KEY,
    machine_id uuid NOT NULL REFERENCES public.machines(id),
    failure_code_id uuid NOT NULL REFERENCES public.failure_codes(id),
    detected_at timestamp with time zone NOT NULL,
    classified_by uuid,
    classified_at timestamp with time zone NOT NULL DEFAULT now(),
    severity character varying(20) NOT NULL,
    description text,
    work_order_id uuid REFERENCES public.work_orders(id),
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid
);
CREATE INDEX idx_failure_events_machine_detected ON public.failure_events (machine_id, detected_at);

CREATE TABLE public.maintenance_recommendations (
    id uuid NOT NULL PRIMARY KEY,
    machine_id uuid NOT NULL REFERENCES public.machines(id),
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    condition_rule_id uuid REFERENCES public.condition_rules(id),
    recommended_action text NOT NULL,
    urgency character varying(20) NOT NULL,
    status character varying(30) NOT NULL DEFAULT 'PROPOSED',
    reviewed_by uuid,
    reviewed_at timestamp with time zone,
    approved_by uuid,
    approved_at timestamp with time zone,
    rejection_reason text,
    maintenance_request_id uuid REFERENCES public.maintenance_requests(id),
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid
);
CREATE INDEX idx_maintenance_recommendations_machine ON public.maintenance_recommendations (machine_id);

CREATE TABLE public.manual_overrides (
    id uuid NOT NULL PRIMARY KEY,
    machine_id uuid NOT NULL REFERENCES public.machines(id),
    parameter_id uuid NOT NULL REFERENCES public.parameter_definitions(id),
    original_value numeric(24,8),
    override_value numeric(24,8) NOT NULL,
    reason text NOT NULL,
    requested_by uuid,
    approved_by uuid,
    status character varying(20) NOT NULL DEFAULT 'ACTIVE',
    expires_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid
);

-- Seed the same boiler-relevant failure code catalogue the original
-- platform seeds (org-independent catalogue -- see FailureCode's
-- docstring in app/models/condition.py).
INSERT INTO public.failure_codes (id, code, category, description, is_active, created_at, updated_at) VALUES
  ('c1a1a001-0000-4000-8000-000000000001', 'TUBE_LEAK', 'BOILER', 'Boiler tube leak', true, now(), now()),
  ('c1a1a001-0000-4000-8000-000000000002', 'REFRACTORY_DAMAGE', 'BOILER', 'Refractory lining damage', true, now(), now()),
  ('c1a1a001-0000-4000-8000-000000000003', 'BURNER_FOULING', 'COMBUSTION', 'Burner fouling / blockage', true, now(), now()),
  ('c1a1a001-0000-4000-8000-000000000004', 'INSTRUMENT_DRIFT', 'INSTRUMENTATION', 'Instrument calibration drift', true, now(), now()),
  ('c1a1a001-0000-4000-8000-000000000005', 'CORROSION', 'MECHANICAL', 'Corrosion of pressure parts', true, now(), now()),
  ('c1a1a001-0000-4000-8000-000000000006', 'SCALING', 'WATER_CHEMISTRY', 'Scale build-up on heat transfer surfaces', true, now(), now()),
  ('c1a1a001-0000-4000-8000-000000000007', 'CONTROL_FAILURE', 'CONTROLS', 'Control system failure', true, now(), now()),
  ('c1a1a001-0000-4000-8000-000000000008', 'SAFETY_TRIP', 'SAFETY', 'Safety interlock trip', true, now(), now());

-- Permission codes: condition.view / condition.write / condition.approve
-- cover Condition Rules, Failure Codes/Events, Maintenance Recommendations
-- and Manual Overrides together, rather than inventing one new code per
-- resource (Alert Rules reuses machine.read/machine.write, matching the
-- original's own documented choice to not introduce a dedicated
-- alert_rule.* permission).
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES
  ('d2f1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e01', 'condition.view', 'condition', 'view', now(), now(), NULL, NULL),
  ('d2f1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e02', 'condition.write', 'condition', 'write', now(), now(), NULL, NULL),
  ('d2f1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e03', 'condition.approve', 'condition', 'approve', now(), now(), NULL, NULL);

INSERT INTO public.role_permissions (role_id, permission_id) VALUES
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'd2f1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e01'), -- SUPER_ADMIN view
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'd2f1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e01'), -- ORG_ADMIN view
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'd2f1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e01'), -- ENGINEER view
  ('3e07c030-3be2-41db-bfc3-3903227acc2e', 'd2f1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e01'), -- OPERATOR view
  ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', 'd2f1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e01'), -- MAINTENANCE view
  ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', 'd2f1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e01'), -- VIEWER view
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'd2f1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e02'), -- SUPER_ADMIN write
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'd2f1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e02'), -- ORG_ADMIN write
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'd2f1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e02'), -- ENGINEER write
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'd2f1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e03'), -- SUPER_ADMIN approve
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'd2f1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e03'), -- ORG_ADMIN approve
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'd2f1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e03'); -- ENGINEER approve
