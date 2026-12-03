-- Batch 14: Decision Support Phase C (the original's own final STEP17
-- phase -- see claude/MPMP_STEP17_Delivery_Report.md section 1/2 for the
-- only design reference; the original Python source does not exist in
-- this checkout). Adds Decision Verification, Decision Effectiveness, the
-- Decision Knowledge Base, Decision Feedback, the Escalation Framework,
-- Notification events, and the Operational Insight Engine on top of
-- batch 13's Phase-B-equivalent Decision Case workflow.
--
-- Disclosed deviations from the original's own Phase C design:
--
-- 1. 8 new tables, not the original's 9 -- command_center_preferences
--    (the per-user default view / 5 Command Center Views widget layout)
--    is deferred. The original's 5 Command Center Views (EXECUTIVE/
--    OPERATIONS/MAINTENANCE/ENERGY/MANAGEMENT tabs) were never built in
--    this checkout's frontend either (batch 12 shipped one single
--    /command-center overview page), so a preferences table with nothing
--    for it to configure would be untested scaffolding. Can be added
--    alongside that frontend work in a future batch.
-- 2. Only 1 new permission (decision_case.verify: SUPER_ADMIN/ORG_ADMIN/
--    ENGINEER, same 3 roles as decision_case.manage -- an engineer-level
--    action per the original's own "Org Admin/Engineer" restriction note)
--    rather than the original's 4 (decision.verify/insight.view/
--    escalation.view/knowledge.view). Viewing insights/escalations/
--    knowledge/notifications reuses the existing command_center.view
--    permission (all 6 roles, same as every other Command Center read in
--    this checkout); managing escalation rules and running the
--    insight/escalation engines reuses the existing command_center.manage
--    permission (SUPER_ADMIN/ORG_ADMIN/ENGINEER) -- both permissions
--    already exist from batch 12, so no new row is needed for them.
-- 3. Decision Verification's BEFORE/AFTER KPI comparison reuses batch 8's
--    real fetchPeriodAverage()/calculation_results machinery verbatim
--    (the same function batch 12's own Health Score KPI component
--    already reads) rather than a parallel calculation. The "completion
--    timestamp" that splits BEFORE from AFTER is derived from the real
--    linked record's own updated_at at the moment its status reached
--    COMPLETED -- this checkout's work_orders/maintenance_requests tables
--    have no dedicated completed_at column of their own, so updated_at is
--    the honest proxy, same discipline as every other derived-timestamp
--    read in this checkout.
-- 4. For a MAINTENANCE_REQUEST-type Decision Action, "real completion"
--    is derived two hops deep: maintenance_requests in this checkout
--    never reaches a COMPLETED status directly (its own lifecycle ends at
--    CONVERTED, see app/api/v1/maintenance/requests/{id}/convert-to-
--    work-order), so completion is read from the downstream work_orders
--    row created by that conversion (work_orders.request_id = the
--    decision_action's maintenance_request_id) reaching COMPLETED itself.
--    This is the real, already-existing cross-module link, not a new
--    shortcut invented for this batch.
-- 5. verification_result has 5 honest values (IMPROVED, WORSENED,
--    NO_CHANGE, INSUFFICIENT_DATA, INCONCLUSIVE) -- INSUFFICIENT_DATA
--    when either period has zero calculated KPI points, INCONCLUSIVE
--    when both periods have data but fewer than 3 points each (too sparse
--    to trust a direction), NO_CHANGE when the change is smaller than a
--    small fixed epsilon. Columns are named absolute_change/
--    relative_pct_change rather than the original's "percentage-point"
--    wording, since a verification can target any calculated KPI, not
--    only a %-unit one -- the frontend labels absolute_change as
--    percentage points only when the KPI's own unit is "%".
-- 6. Decision Effectiveness's energy_impact and emission_impact are
--    ALWAYS {available: false, value: null, message: "..."} in this
--    checkout, honestly, never fabricated: no fuel_prices/energy_prices/
--    emission_factors master-data table exists yet anywhere in this
--    checkout (the "Emission & GWP Factors" backlog item is still
--    undelivered) for a cost/emission delta to be computed from.
--    production_impact (BOILER_STEAM_PRODUCTION before/after) and
--    maintenance_impact (real work_orders+maintenance_requests count on
--    the machine before/after) are both genuinely computed from real
--    data.
-- 7. The Decision Knowledge Base is only ever populated automatically, by
--    /verify itself, for a conclusive result (IMPROVED, WORSENED, or
--    NO_CHANGE -- all three are real findings, as opposed to
--    INSUFFICIENT_DATA/INCONCLUSIVE, where nothing conclusive is actually
--    known) -- there is no manual knowledge-entry creation endpoint.
--    decision_knowledge.disclaimer NOT NULL DEFAULT's the fixed
--    non-proof disclaimer text at the database level, so no row can ever
--    exist without it, mirroring decision_feedback's own
--    is_informational_only CHECK-pinned pattern from Phase B's design
--    discipline.
-- 8. decision_feedback.is_informational_only is pinned TRUE by a
--    database CHECK constraint, same as the original's own design intent
--    -- there is no representable row state where feedback could be
--    anything but informational context, and nothing in the
--    Recommendation Engine (unchanged since batch 13) ever reads this
--    table.
-- 9. 4 escalation trigger types, chosen to map onto this checkout's own
--    actual lifecycle columns rather than the original's unstated exact
--    4 (not given in either delivery report): CASE_STALE (a Decision Case
--    sitting in DRAFT/DATA_REQUESTED/UNDER_REVIEW past a configurable
--    age), ACTION_OVERDUE (a Decision Action sitting PENDING/DISPATCHED
--    past a configurable age), HIGH_PRIORITY_ISSUE_NO_CASE (a P1/P2
--    Operational Issue, open past a configurable age, with no Decision
--    Case opened against it), UNVERIFIED_IMPLEMENTED_CASE (a case sitting
--    IMPLEMENTED past a configurable age with no decision_verifications
--    row yet). Evaluation is idempotent via a partial unique index on
--    (rule_id, subject_key) WHERE resolved_at IS NULL -- re-evaluating
--    unchanged state produces zero new rows, same guarantee the original
--    disclosed and this batch's own local smoke test re-confirms.
-- 10. notification_events supports all 5 channels in its CHECK constraint
--    (IN_APP, EMAIL, SMS, PUSH, WEBHOOK) for schema completeness, but this
--    batch's code only ever INSERTs IN_APP rows (dispatch_status
--    DISPATCHED) -- this checkout has no outbound send infrastructure of
--    any kind, so a row for any other channel would misrepresent an
--    attempt that never happened; honest omission, not a fake NOT_SUPPORTED
--    row. 3 event types generated automatically (CASE_SUBMITTED,
--    CASE_DECIDED, ESCALATION_TRIGGERED) -- a narrower set than the
--    original's unstated full list, chosen as the 3 moments this
--    checkout's own code can detect without inventing new signals.
-- 11. 3 operational_insights templates (RECURRING_ISSUE,
--    EFFICIENCY_DRIFT, MAINTENANCE_BACKLOG_RISK), all generated_by='RULE'
--    (database CHECK-pinned, never an LLM call) with the same hedged
--    "may indicate"/"is consistent with" language discipline as batch
--    12's Issue Correlation Engine -- a narrower set than the original's
--    unstated exact templates, chosen to reuse data this checkout already
--    has (Operational Issues, calculation_results, work_orders/
--    maintenance_requests) without inventing new upstream signals.
--
-- Decision Support only, never Automatic Control (unchanged, still
-- true of every line in this migration and the code built on it):
-- nothing here writes to a PLC/DCS/SCADA/actuator or auto-executes a
-- maintenance action. Verification and effectiveness are OBSERVATIONS
-- read through the same real calculation machinery as every other KPI in
-- this checkout, explicitly hedged ("consistent with, does not by itself
-- prove") and never claimed as proof of causation; escalations and
-- notifications only ever surface information for a human to act on.

CREATE TABLE public.decision_verifications (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    case_id uuid NOT NULL REFERENCES public.decision_cases(id),
    action_id uuid NOT NULL REFERENCES public.decision_actions(id),
    kpi_code character varying(100) NOT NULL,
    completed_at timestamp with time zone NOT NULL,
    before_period_start date NOT NULL,
    before_period_end date NOT NULL,
    after_period_start date NOT NULL,
    after_period_end date NOT NULL,
    before_value numeric,
    before_points integer NOT NULL DEFAULT 0,
    after_value numeric,
    after_points integer NOT NULL DEFAULT 0,
    absolute_change numeric,
    relative_pct_change numeric,
    result character varying(20) NOT NULL,
    narrative text NOT NULL,
    is_latest boolean NOT NULL DEFAULT true,
    supersedes_id uuid REFERENCES public.decision_verifications(id),
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    CONSTRAINT chk_decision_verification_result CHECK (result IN ('IMPROVED', 'WORSENED', 'NO_CHANGE', 'INSUFFICIENT_DATA', 'INCONCLUSIVE'))
);
CREATE INDEX idx_decision_verifications_case ON public.decision_verifications (case_id, is_latest);

CREATE TABLE public.decision_effectiveness (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    case_id uuid NOT NULL REFERENCES public.decision_cases(id),
    verification_id uuid NOT NULL REFERENCES public.decision_verifications(id),
    production_impact jsonb NOT NULL,
    maintenance_impact jsonb NOT NULL,
    energy_impact jsonb NOT NULL,
    emission_impact jsonb NOT NULL,
    is_latest boolean NOT NULL DEFAULT true,
    supersedes_id uuid REFERENCES public.decision_effectiveness(id),
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid
);
CREATE INDEX idx_decision_effectiveness_case ON public.decision_effectiveness (case_id, is_latest);

-- disclaimer has a fixed DEFAULT so no row can exist without it
-- (deviation #7); application code never overrides it.
CREATE TABLE public.decision_knowledge (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    case_id uuid NOT NULL REFERENCES public.decision_cases(id),
    verification_id uuid NOT NULL REFERENCES public.decision_verifications(id),
    machine_id uuid NOT NULL REFERENCES public.machines(id),
    title character varying(200) NOT NULL,
    issue_summary text,
    action_taken_summary text NOT NULL,
    outcome_summary text NOT NULL,
    result character varying(20) NOT NULL,
    disclaimer text NOT NULL DEFAULT 'This entry describes what was observed after one past decision on one machine. It is historical context only -- it does not prove the action caused the outcome, and it is not a guarantee that a similar action will produce a similar result elsewhere.',
    is_latest boolean NOT NULL DEFAULT true,
    supersedes_id uuid REFERENCES public.decision_knowledge(id),
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT chk_decision_knowledge_result CHECK (result IN ('IMPROVED', 'WORSENED', 'NO_CHANGE'))
);
CREATE INDEX idx_decision_knowledge_org ON public.decision_knowledge (organization_id, is_latest);
CREATE INDEX idx_decision_knowledge_machine ON public.decision_knowledge (machine_id);

-- is_informational_only is pinned TRUE at the database level (deviation
-- #8) -- no row can ever claim to be anything else.
CREATE TABLE public.decision_feedback (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    case_id uuid NOT NULL REFERENCES public.decision_cases(id),
    feedback_text text NOT NULL,
    usefulness_rating integer,
    is_informational_only boolean NOT NULL DEFAULT true,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    CONSTRAINT chk_decision_feedback_informational CHECK (is_informational_only = true),
    CONSTRAINT chk_decision_feedback_rating CHECK (usefulness_rating IS NULL OR (usefulness_rating BETWEEN 1 AND 5))
);
CREATE INDEX idx_decision_feedback_case ON public.decision_feedback (case_id);

CREATE TABLE public.escalation_rules (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    trigger_type character varying(40) NOT NULL,
    threshold_hours integer NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    description text,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    CONSTRAINT chk_escalation_rule_trigger CHECK (trigger_type IN ('CASE_STALE', 'ACTION_OVERDUE', 'HIGH_PRIORITY_ISSUE_NO_CASE', 'UNVERIFIED_IMPLEMENTED_CASE')),
    CONSTRAINT chk_escalation_rule_threshold CHECK (threshold_hours > 0)
);
CREATE INDEX idx_escalation_rules_org ON public.escalation_rules (organization_id, is_active);

CREATE TABLE public.escalation_events (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    rule_id uuid NOT NULL REFERENCES public.escalation_rules(id),
    trigger_type character varying(40) NOT NULL,
    subject_type character varying(30) NOT NULL,
    subject_id uuid NOT NULL,
    subject_key character varying(80) NOT NULL,
    message text NOT NULL,
    triggered_at timestamp with time zone NOT NULL DEFAULT now(),
    resolved_at timestamp with time zone,
    resolved_by uuid,
    resolution_note text,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT chk_escalation_event_subject_type CHECK (subject_type IN ('decision_case', 'decision_action', 'operational_issue'))
);
CREATE UNIQUE INDEX uq_escalation_event_open_subject ON public.escalation_events (rule_id, subject_key) WHERE resolved_at IS NULL;
CREATE INDEX idx_escalation_events_org ON public.escalation_events (organization_id, resolved_at);

CREATE TABLE public.notification_events (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    user_id uuid NOT NULL REFERENCES public.users(id),
    event_type character varying(40) NOT NULL,
    channel character varying(20) NOT NULL,
    dispatch_status character varying(20) NOT NULL,
    subject_type character varying(30) NOT NULL,
    subject_id uuid NOT NULL,
    title character varying(200) NOT NULL,
    body text,
    read_at timestamp with time zone,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT chk_notification_event_type CHECK (event_type IN ('CASE_SUBMITTED', 'CASE_DECIDED', 'ESCALATION_TRIGGERED')),
    CONSTRAINT chk_notification_channel CHECK (channel IN ('IN_APP', 'EMAIL', 'SMS', 'PUSH', 'WEBHOOK')),
    CONSTRAINT chk_notification_dispatch_status CHECK (dispatch_status IN ('DISPATCHED', 'NOT_SUPPORTED', 'FAILED'))
);
CREATE INDEX idx_notification_events_user ON public.notification_events (user_id, read_at);

CREATE TABLE public.operational_insights (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    machine_id uuid REFERENCES public.machines(id),
    insight_type character varying(40) NOT NULL,
    title character varying(200) NOT NULL,
    narrative text NOT NULL,
    supporting_data jsonb,
    generated_by character varying(10) NOT NULL DEFAULT 'RULE',
    is_latest boolean NOT NULL DEFAULT true,
    supersedes_id uuid REFERENCES public.operational_insights(id),
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT chk_operational_insight_type CHECK (insight_type IN ('RECURRING_ISSUE', 'EFFICIENCY_DRIFT', 'MAINTENANCE_BACKLOG_RISK')),
    CONSTRAINT chk_operational_insight_generated_by CHECK (generated_by = 'RULE')
);
CREATE INDEX idx_operational_insights_org ON public.operational_insights (organization_id, is_latest);

INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES
  ('a1b2c3d4-3333-4a5b-8c6d-7e8f9a0b3c03', 'decision_case.verify', 'decision_case', 'verify', now(), now(), NULL, NULL);

-- decision_case.verify: SUPER_ADMIN/ORG_ADMIN/ENGINEER, same 3 roles as
-- decision_case.manage (deviation #2). Viewing/managing escalation rules,
-- insights, knowledge, and notifications all reuse the existing
-- command_center.view/command_center.manage permissions from batch 12 --
-- no new rows needed for those.
INSERT INTO public.role_permissions (role_id, permission_id) VALUES
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'a1b2c3d4-3333-4a5b-8c6d-7e8f9a0b3c03'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'a1b2c3d4-3333-4a5b-8c6d-7e8f9a0b3c03'),
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'a1b2c3d4-3333-4a5b-8c6d-7e8f9a0b3c03');
