-- Batch 12: Command Center & Decision Support (foundation).
--
-- Ports the first slice of the original's STEP17 "Operational Command
-- Center & Decision Support System" (claude/MPMP_STEP17_Delivery_Report.md
-- and claude/MPMP_STEP17_PhaseB_Delivery_Report.md -- the original Python
-- source does not exist in this checkout, so these two reports are the
-- only design reference). The original is enormous: a full
-- Signal->Issue->Diagnosis->Prediction->Scenario->Recommendation->
-- Decision->Action->Verification->Learning lifecycle built in three
-- phases (A: Command Center/Health Score/Issue lifecycle/Correlation/
-- Priority; B: Decision Case/Evidence/Options/Simulation/Trade-off/
-- Recommendation/human Decision Workflow/Action Integration; C: Decision
-- Verification/Effectiveness/Knowledge Base/Feedback/Escalation/
-- Notification/Insight Engine/reporting) -- 21 tables, ~35 endpoints, 10
-- frontend routes in total.
--
-- This batch ports ONLY the original's own Phase A scope -- Command
-- Center summary, an Operational Health Score, the Operational Issue
-- lifecycle, an Issue Correlation Engine, and a Decision Priority Engine
-- -- mirroring the original's own phased delivery. Phase B (the actual
-- Decision Case/Evidence/Options/human-approval workflow) and Phase C
-- (Verification/Effectiveness/Knowledge Base/Escalation/Notification/
-- Insight Engine) are explicitly deferred to a possible future batch,
-- exactly as the original itself staged them. Full disclosure of every
-- deviation from the Phase A design the reports describe:
--
-- 1. Three Issue-opening signals instead of the original's Alerts +
--    Diagnostics + Predictions: this checkout has no STEP15-equivalent ML
--    prediction module (it is still on the open backlog, see
--    claude/MPMP_STEP25_Historian_Data_Quality_Delivery_Report.md's own
--    "deferred" list), so this batch opens issues from Alerts,
--    Diagnostic Results, and Failure Events instead -- the three real
--    "something is wrong" signals that exist in this checkout.
-- 2. 9 issue statuses instead of the original's 13: OPEN, ACKNOWLEDGED,
--    INVESTIGATING, ACTION_PLANNED, IN_PROGRESS, RESOLVED, CLOSED,
--    REOPENED, DISMISSED. The original source naming its other 4 statuses
--    does not exist in this checkout, so 9 commonly-meaningful states
--    covering the same open->triage->resolve->close->reopen arc were
--    chosen rather than guessing the other 4 names. Status history
--    (operational_issue_status_history) is append-only, matching the
--    original's own discipline.
-- 3. 5 Health Score components instead of the original's stated 7, for
--    the same reason as batch 11's 4-vs-7 Data Quality dimensions: the
--    original source naming its other 2 components does not exist in
--    this checkout. The 5 chosen each reuse an existing engine rather
--    than inventing a new one: kpi_performance (reuses the Targets & KPI
--    engine's own resolveTarget/computeKpiStatus, batch 9, for
--    BOILER_DIRECT_EFFICIENCY + BOILER_SPECIFIC_FUEL_CONSUMPTION),
--    alerts (open alerts.severity), diagnostics (open
--    diagnostic_results.score_band), data_quality (the LATEST
--    data_quality_scores.overall_score, batch 11, read verbatim, never
--    recomputed), and maintenance_backlog (overdue work_orders + open
--    maintenance_requests). Weights are a plain editable JSON column
--    (command_center_health_weights), default equal (0.2 each); a
--    component with nothing to measure is NULL (never 0) and the overall
--    score renormalizes across only the scorable components -- the exact
--    discipline claude/MPMP_Dashboard_Reference.md section 7 and batch
--    11's data_quality_scores already established in this codebase.
-- 4. The Health Score itself is computed-on-read, not persisted -- unlike
--    data_quality_scores' own is_latest ledger. A machine's health can
--    change the moment any upstream row changes (a new alert, a closed
--    work order), so a persisted, possibly-stale score would be actively
--    misleading for an operational dashboard tile; this mirrors the
--    existing /api/v1/dashboard/summary and /api/v1/targets/status
--    endpoints, which are also computed fresh on every call.
-- 5. The Issue Correlation Engine is computed-on-read, not a persisted
--    table -- two heuristics only (TEMPORAL_PROXIMITY: other open issues
--    on the same machine opened within a configurable window;
--    SHARED_ALERT_KPI: issues whose source alert shares the same
--    kpi_code), each surfaced only as hedged "possibly related" language,
--    never an unhedged causal claim, matching the original's own
--    discipline. The original's richer correlation inputs (including
--    MaintenancePrediction) don't exist here per #1.
-- 6. The Decision Priority Engine computes priority_score (0-100) and
--    priority_band (P1_CRITICAL..P5_MONITOR, 5 bands as the original
--    specifies) from issue severity, the linked machine's own asset
--    criticality (batch 10's assets.criticality, when the machine has a
--    linked asset), issue age, and correlation count. priority_confidence
--    is a SEPARATE 0-100 column (never merged into priority_score) equal
--    to the fraction of those inputs that had real data -- matching the
--    original's own explicit "confidence kept structurally separate from
--    priority" rule. Both are persisted directly on operational_issues
--    (a derived/cache field recomputed by a dedicated action, the same
--    discipline diagnostic_results.score/score_band already use in this
--    codebase) -- not an append-only ledger, since a priority recompute
--    is a refresh of a derived number, not a new observation.
-- 7. No Decision Case / Evidence / Options / Simulation Integration /
--    Trade-off / Recommendation Engine / human Decision Workflow / Action
--    Integration (all Phase B in the original) -- this batch's "decision
--    queue" is honestly just the ranked list of open Operational Issues
--    by priority_score, not a persisted Decision Case. A future batch
--    should build the real Decision Case model on top of these issues.
-- 8. No Decision Verification / Effectiveness / Knowledge Base / Feedback
--    / Escalation Framework / Notification events / Operational Insight
--    Engine / Command Center report (all Phase C in the original).
-- 9. Only 2 new permissions (command_center.view, command_center.manage)
--    instead of the original's much larger permission set --
--    command_center.manage covers issue status transitions, the
--    alerts/diagnostics/failure-events sync, running the priority engine,
--    and editing health-score weights.

CREATE TABLE public.operational_issues (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    machine_id uuid NOT NULL REFERENCES public.machines(id),
    title character varying(200) NOT NULL,
    description text,
    source_type character varying(20) NOT NULL,
    source_id uuid,
    severity character varying(20) NOT NULL,
    status character varying(20) NOT NULL DEFAULT 'OPEN',
    priority_band character varying(20),
    priority_score numeric(5,2),
    priority_confidence numeric(5,2),
    priority_computed_at timestamp with time zone,
    opened_at timestamp with time zone NOT NULL DEFAULT now(),
    resolved_at timestamp with time zone,
    closed_at timestamp with time zone,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    CONSTRAINT chk_operational_issue_source_type CHECK (source_type IN ('ALERT', 'DIAGNOSTIC', 'FAILURE_EVENT', 'MANUAL')),
    CONSTRAINT chk_operational_issue_severity CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    CONSTRAINT chk_operational_issue_status CHECK (status IN ('OPEN', 'ACKNOWLEDGED', 'INVESTIGATING', 'ACTION_PLANNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REOPENED', 'DISMISSED')),
    CONSTRAINT chk_operational_issue_priority_band CHECK (priority_band IS NULL OR priority_band IN ('P1_CRITICAL', 'P2_HIGH', 'P3_MEDIUM', 'P4_LOW', 'P5_MONITOR'))
);
CREATE INDEX idx_operational_issues_machine ON public.operational_issues (machine_id, status);
CREATE INDEX idx_operational_issues_org_status ON public.operational_issues (organization_id, status);
CREATE INDEX idx_operational_issues_priority ON public.operational_issues (priority_score DESC NULLS LAST);
-- Idempotent sync: a given alert/diagnostic-result/failure-event is only
-- ever opened into one Operational Issue, same pattern as batch 11's
-- uq_historian_source_measurement.
CREATE UNIQUE INDEX uq_operational_issue_source ON public.operational_issues (source_type, source_id) WHERE source_id IS NOT NULL;

CREATE TABLE public.operational_issue_status_history (
    id uuid NOT NULL PRIMARY KEY,
    issue_id uuid NOT NULL REFERENCES public.operational_issues(id),
    from_status character varying(20),
    to_status character varying(20) NOT NULL,
    note text,
    changed_by uuid,
    changed_at timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX idx_operational_issue_status_history_issue ON public.operational_issue_status_history (issue_id, changed_at);

CREATE TABLE public.command_center_health_weights (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid REFERENCES public.organizations(id),
    weights jsonb NOT NULL,
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_by uuid
);
-- At most one global default row (organization_id IS NULL) and at most
-- one override row per organization.
CREATE UNIQUE INDEX uq_cc_health_weights_global ON public.command_center_health_weights ((organization_id IS NULL)) WHERE organization_id IS NULL;
CREATE UNIQUE INDEX uq_cc_health_weights_org ON public.command_center_health_weights (organization_id) WHERE organization_id IS NOT NULL;

INSERT INTO public.command_center_health_weights (id, organization_id, weights, updated_at, updated_by) VALUES
  ('b2c3d4e5-2222-4a5b-8c6d-7e8f9a0b2c01', NULL, '{"kpi_performance": 0.2, "alerts": 0.2, "diagnostics": 0.2, "data_quality": 0.2, "maintenance_backlog": 0.2}'::jsonb, now(), NULL);

INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES
  ('a1b2c3d4-2222-4a5b-8c6d-7e8f9a0b2c01', 'command_center.view', 'command_center', 'view', now(), now(), NULL, NULL),
  ('a1b2c3d4-2222-4a5b-8c6d-7e8f9a0b2c02', 'command_center.manage', 'command_center', 'manage', now(), now(), NULL, NULL);

-- command_center.view: all 6 roles.
INSERT INTO public.role_permissions (role_id, permission_id) VALUES
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'a1b2c3d4-2222-4a5b-8c6d-7e8f9a0b2c01'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'a1b2c3d4-2222-4a5b-8c6d-7e8f9a0b2c01'),
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'a1b2c3d4-2222-4a5b-8c6d-7e8f9a0b2c01'),
  ('3e07c030-3be2-41db-bfc3-3903227acc2e', 'a1b2c3d4-2222-4a5b-8c6d-7e8f9a0b2c01'),
  ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', 'a1b2c3d4-2222-4a5b-8c6d-7e8f9a0b2c01'),
  ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', 'a1b2c3d4-2222-4a5b-8c6d-7e8f9a0b2c01'),
  -- command_center.manage: SUPER_ADMIN/ORG_ADMIN/ENGINEER.
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'a1b2c3d4-2222-4a5b-8c6d-7e8f9a0b2c02'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'a1b2c3d4-2222-4a5b-8c6d-7e8f9a0b2c02'),
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'a1b2c3d4-2222-4a5b-8c6d-7e8f9a0b2c02');
