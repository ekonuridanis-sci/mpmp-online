-- Batch 13: Decision Support (Phase B equivalent).
--
-- Ports the original's STEP17 Phase B scope (claude/MPMP_STEP17_PhaseB_Delivery_Report.md
-- -- the original Python source does not exist in this checkout, so that
-- report plus claude/MPMP_STEP17_Delivery_Report.md's summary are the only
-- design reference) on top of batch 12's Phase-A-equivalent Command Center
-- (operational_issues, the Health Score, Issue Correlation, Decision
-- Priority Engine). Phase B adds the Decision Case data model, Evidence,
-- Options, Simulation Integration, Trade-off Analysis, a Recommendation
-- Engine, the full human Decision Workflow (approve/reject/defer/
-- request-data/supersede), and Action Integration.
--
-- **Decision Support only, never Automatic Control** -- the same
-- non-negotiable framing the original independently verified for itself:
-- nothing here writes to a PLC/DCS/SCADA/actuator or auto-executes a
-- maintenance action. Every option ends at an explicit human /decide call
-- before any real work_orders/maintenance_requests row is created, exactly
-- mirroring this checkout's own existing maintenance-recommendation
-- approval flow (batch 6's maintenance_recommendations.approve).
--
-- Disclosed deviations from the original's own Phase B design:
--
-- 1. No case_number/human-readable code column (e.g. the original seed's
--    "DC-DEMO-01"). operational_issues (batch 12) and every other
--    operational entity in this checkout (alerts, diagnostic_results,
--    failure_events) is likewise referenced only by its uuid id and title
--    in both the API and UI, never a separate sequential code -- adding
--    one here would be new, untested surface this checkout has no
--    precedent for. A case is identified by its title + id, same as an
--    Operational Issue.
-- 2. 9 case statuses (DRAFT, DATA_REQUESTED, UNDER_REVIEW, APPROVED,
--    REJECTED, DEFERRED, SUPERSEDED, IMPLEMENTED, CLOSED) rather than
--    whatever exact set the original used (not stated in either delivery
--    report) -- chosen to mirror operational_issues' own 9-status
--    discipline (migration 20261202170000, deviation #2) and to cover the
--    same open->triage->decide->act->close arc the brief's workflow verbs
--    (approve/reject/defer/request-data/supersede) imply. Status history
--    is append-only (decision_case_status_history), same as
--    operational_issue_status_history.
-- 3. Trade-off Analysis and the Recommendation Engine are computed-on-read
--    only, exactly as the original's own Phase B notes insist ("this also
--    trivially guarantees no best-option/ranking field can exist") --
--    decision_options therefore has NO rank/is_recommended/confidence
--    column of any kind; confidence is computed fresh from the case's own
--    evidence every time /recommendations is called, and is evidence-
--    quality only, never implied as an outcome success probability
--    (same discipline as batch 12's priority_confidence).
-- 4. Simulation Integration reuses batch 8's real what-if engine
--    (runWhatIf / analytics_scenarios) verbatim rather than duplicating
--    calculation logic: decision_simulations.analytics_scenario_id points
--    at a REAL row created by the exact same POST
--    /analytics/machines/{id}/what-if path every other what-if run uses.
--    An option can also carry an estimate-only simulation (no machine
--    data to simulate against, or a non-KPI qualitative estimate) --
--    is_estimate_only=true, analytics_scenario_id NULL -- tracked
--    honestly rather than faked.
-- 5. Of the 8 DecisionActionType values (WORK_ORDER, MAINTENANCE_REQUEST,
--    INSPECTION, CALIBRATION, ENGINEERING_TASK, OPERATIONAL_REVIEW,
--    DATA_CORRECTION, MONITORING_TASK -- all 8 named in the Phase B
--    report, so kept verbatim), only the first 2 dispatch to a real
--    engine (this checkout's own batch 8/9 work_orders/
--    maintenance_requests tables) exactly as the original itself
--    disclosed; the other 6 are tracked honestly and only within
--    decision_actions.status, per the original's own stated deferral.
-- 6. Separation-of-duty for the APPROVE decision defaults ON (the actor
--    deciding cannot be the case's own creator), read from
--    system_settings key 'decision_support.separation_of_duty'
--    (org-scoped, '' falls back to the global default of enabled) --
--    same flat key/value system_settings table this checkout's Settings
--    page already uses (no seed row; the service falls back to "enabled"
--    when absent, mirroring batch 12's own health-weights
--    fallback-to-default discipline). This matches the original's own
--    "defaults ON, the more restrictive default" note.
-- 7. Only 2 new permissions: decision_case.manage (propose/evidence/
--    options/simulate/submit/actions -- SUPER_ADMIN/ORG_ADMIN/ENGINEER,
--    same 3 roles as command_center.manage) and decision_case.approve
--    (the actual human decide() call -- SUPER_ADMIN/ORG_ADMIN only, a
--    stricter subset reflecting real approval authority and giving the
--    separation-of-duty rule something to actually separate). Viewing a
--    case reuses the existing command_center.view permission (all 6
--    roles) -- a Decision Case is part of the Command Center, not a
--    separate module.
-- 8. Still deferred to a possible future Phase C: Decision Verification,
--    Decision Effectiveness, Decision Knowledge Base, Decision Feedback,
--    the Escalation Framework, Notification events, the Operational
--    Insight Engine, and a Command Center report -- none of this batch's
--    tables or endpoints touch any of those.

CREATE TABLE public.decision_cases (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    machine_id uuid NOT NULL REFERENCES public.machines(id),
    operational_issue_id uuid REFERENCES public.operational_issues(id),
    title character varying(200) NOT NULL,
    description text,
    status character varying(20) NOT NULL DEFAULT 'DRAFT',
    selected_option_id uuid,
    decided_at timestamp with time zone,
    decided_by uuid,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    CONSTRAINT chk_decision_case_status CHECK (status IN ('DRAFT', 'DATA_REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'DEFERRED', 'SUPERSEDED', 'IMPLEMENTED', 'CLOSED'))
);
CREATE INDEX idx_decision_cases_org_status ON public.decision_cases (organization_id, status);
CREATE INDEX idx_decision_cases_machine ON public.decision_cases (machine_id);
CREATE INDEX idx_decision_cases_issue ON public.decision_cases (operational_issue_id);

CREATE TABLE public.decision_case_status_history (
    id uuid NOT NULL PRIMARY KEY,
    case_id uuid NOT NULL REFERENCES public.decision_cases(id),
    from_status character varying(20),
    to_status character varying(20) NOT NULL,
    note text,
    changed_by uuid,
    changed_at timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX idx_decision_case_status_history_case ON public.decision_case_status_history (case_id, changed_at);

-- Polymorphic evidence link (source_id has no FK, same discipline as
-- operational_issues.source_id in batch 12 -- it can point at alerts,
-- diagnostic_results, failure_events, analytics_results,
-- analytics_opportunities, or measurements depending on evidence_type).
CREATE TABLE public.decision_evidence (
    id uuid NOT NULL PRIMARY KEY,
    case_id uuid NOT NULL REFERENCES public.decision_cases(id),
    evidence_type character varying(30) NOT NULL,
    source_id uuid,
    summary text NOT NULL,
    added_at timestamp with time zone NOT NULL DEFAULT now(),
    added_by uuid,
    CONSTRAINT chk_decision_evidence_type CHECK (evidence_type IN ('ALERT', 'DIAGNOSTIC_RESULT', 'FAILURE_EVENT', 'ANALYTICS_RESULT', 'ANALYTICS_OPPORTUNITY', 'MEASUREMENT', 'MANUAL_NOTE'))
);
CREATE INDEX idx_decision_evidence_case ON public.decision_evidence (case_id);

CREATE TABLE public.decision_options (
    id uuid NOT NULL PRIMARY KEY,
    case_id uuid NOT NULL REFERENCES public.decision_cases(id),
    title character varying(200) NOT NULL,
    description text,
    action_type character varying(30) NOT NULL,
    estimated_cost numeric(14,2),
    estimated_duration_hours numeric(8,2),
    pros jsonb,
    cons jsonb,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    CONSTRAINT chk_decision_option_action_type CHECK (action_type IN ('WORK_ORDER', 'MAINTENANCE_REQUEST', 'INSPECTION', 'CALIBRATION', 'ENGINEERING_TASK', 'OPERATIONAL_REVIEW', 'DATA_CORRECTION', 'MONITORING_TASK'))
);
CREATE INDEX idx_decision_options_case ON public.decision_options (case_id);

-- Forward reference resolved now that decision_options exists.
ALTER TABLE public.decision_cases
  ADD CONSTRAINT fk_decision_case_selected_option FOREIGN KEY (selected_option_id) REFERENCES public.decision_options(id);

-- analytics_scenario_id is nullable -- deviation #4 (estimate-only options).
CREATE TABLE public.decision_simulations (
    id uuid NOT NULL PRIMARY KEY,
    option_id uuid NOT NULL REFERENCES public.decision_options(id),
    analytics_scenario_id uuid REFERENCES public.analytics_scenarios(id),
    kpi_code character varying(100) NOT NULL,
    is_estimate_only boolean NOT NULL DEFAULT false,
    baseline_value numeric,
    hypothetical_value numeric,
    delta numeric,
    notes text,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid
);
CREATE INDEX idx_decision_simulations_option ON public.decision_simulations (option_id);

CREATE TABLE public.decision_approvals (
    id uuid NOT NULL PRIMARY KEY,
    case_id uuid NOT NULL REFERENCES public.decision_cases(id),
    action character varying(20) NOT NULL,
    selected_option_id uuid REFERENCES public.decision_options(id),
    superseded_by_case_id uuid REFERENCES public.decision_cases(id),
    notes text,
    decided_by uuid NOT NULL,
    decided_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT chk_decision_approval_action CHECK (action IN ('APPROVE', 'REJECT', 'DEFER', 'REQUEST_DATA', 'SUPERSEDE'))
);
CREATE INDEX idx_decision_approvals_case ON public.decision_approvals (case_id, decided_at);

CREATE TABLE public.decision_actions (
    id uuid NOT NULL PRIMARY KEY,
    case_id uuid NOT NULL REFERENCES public.decision_cases(id),
    option_id uuid NOT NULL REFERENCES public.decision_options(id),
    action_type character varying(30) NOT NULL,
    status character varying(20) NOT NULL DEFAULT 'PENDING',
    work_order_id uuid REFERENCES public.work_orders(id),
    maintenance_request_id uuid REFERENCES public.maintenance_requests(id),
    notes text,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    CONSTRAINT chk_decision_action_status CHECK (status IN ('PENDING', 'DISPATCHED', 'COMPLETED', 'CANCELLED'))
);
CREATE INDEX idx_decision_actions_case ON public.decision_actions (case_id);

INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES
  ('a1b2c3d4-3333-4a5b-8c6d-7e8f9a0b3c01', 'decision_case.manage', 'decision_case', 'manage', now(), now(), NULL, NULL),
  ('a1b2c3d4-3333-4a5b-8c6d-7e8f9a0b3c02', 'decision_case.approve', 'decision_case', 'approve', now(), now(), NULL, NULL);

-- decision_case.manage: SUPER_ADMIN/ORG_ADMIN/ENGINEER (same 3 roles as
-- command_center.manage). decision_case.approve: SUPER_ADMIN/ORG_ADMIN
-- only -- a stricter subset, giving the separation-of-duty rule between
-- proposer and approver something to actually separate.
INSERT INTO public.role_permissions (role_id, permission_id) VALUES
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'a1b2c3d4-3333-4a5b-8c6d-7e8f9a0b3c01'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'a1b2c3d4-3333-4a5b-8c6d-7e8f9a0b3c01'),
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'a1b2c3d4-3333-4a5b-8c6d-7e8f9a0b3c01'),
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'a1b2c3d4-3333-4a5b-8c6d-7e8f9a0b3c02'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'a1b2c3d4-3333-4a5b-8c6d-7e8f9a0b3c02');
