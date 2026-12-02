-- Sixth module batch: Diagnostics & Machine Events, per the user's choice
-- ("Diagnostics & Machine Events (Direkomendasikan)"). Ports STEP7 of the
-- original backend: authored diagnostic correlation rules, raised
-- diagnostics with follow-up actions, a per-machine event timeline, alert
-- investigation notes, notification-rule config, and alert suppression
-- windows.
--
-- LESSON FROM BATCH 5 applied here: checked first whether any of these
-- table/permission names already exist in the base init schema
-- (20261201060000) before writing this migration. None of
-- diagnostic_rules/diagnostic_results/diagnostic_actions/machine_events/
-- alert_investigations/alert_notification_rules/alert_suppressions, nor
-- their permission codes, exist yet -- confirmed clear to create.
--
-- DISCLOSED SCOPE TRIMMING vs. the original:
--
-- 1. No background evaluation engine. The original's
--    diagnostic_service.evaluate_machine() runs continuously/on a
--    schedule, scanning every machine against every enabled
--    DiagnosticRule's conditions (a mix of ALERT_OPEN and TREND
--    condition types) and raising/updating DiagnosticResult rows
--    automatically. No scheduled-job runtime exists in this serverless
--    port (same limitation as condition_rules/maintenance_recommendations
--    in batch 3), so POST /api/v1/diagnostic-results is a manual
--    "evaluate this rule against this machine right now" action instead
--    of a background scan. It is NOT a rubber stamp: it genuinely queries
--    the machine's real currently-OPEN alerts, matches them against the
--    rule's authored ALERT_OPEN conditions (by alert_rules.code), refuses
--    to raise anything if zero conditions actually matched (preserving
--    the original's "always grounded in a currently open alert" rule),
--    and computes a real score from the rule's authored point values plus
--    how long the oldest matched alert has been open. TREND conditions
--    (which would need a trend/historian analysis engine this platform
--    does not have) are recorded in matched_conditions as "not
--    evaluated" rather than silently ignored, so the evidence trail stays
--    honest about what was and wasn't actually checked.
-- 2. machine_events is populated only by this batch's own write paths
--    (a diagnostic raised/updated/resolved, a suppression started/ended)
--    -- not retroactively backfilled with ALERT_TRIGGERED/ALERT_RECOVERED/
--    MACHINE_STATUS_CHANGE/DATA_GAP events for alerts and status changes
--    that happened in prior batches or that happen through routes this
--    batch doesn't touch (e.g. existing alert create/acknowledge routes
--    are not modified to also write a machine_events row). Same
--    "instrument only what this batch adds" discipline as batch 5's audit
--    log.
-- 3. alert_notification_rules is configuration-only storage, exactly as
--    disclosed in the original's own docstring: no SMTP/SMS/push/webhook
--    sender exists anywhere in this ported platform, so creating a rule
--    here never actually sends anything -- it only records who/what
--    channel/what severity threshold would be notified.
-- 4. alert_suppressions has no background worker to end a suppression
--    when its ends_at timestamp passes, nor to revert a machine's status
--    off MAINTENANCE at that point -- ending (and the status flip back)
--    only happens through the explicit POST .../end-now action. Starting
--    a MACHINE-scoped suppression with reason=MAINTENANCE does set
--    machines.status='MAINTENANCE' (mirroring the original's real
--    behavior, since the machines table already has that status column),
--    and ending one reverts it to 'ACTIVE' (the value this ported schema's
--    seed data actually uses for machines.status -- not the original's
--    MachineOperatingStatus enum, which was never ported) only if it is still
--    'MAINTENANCE' at that moment (never clobbers an unrelated status
--    change made in between).
-- 5. DiagnosticAction.assigned_to is a free-form user_id reference with no
--    cross-org assignment guard beyond the usual org-scoped 404 (assigning
--    to a user is not re-validated against that user's own organization
--    membership here, since no such check exists in the original either
--    for this specific field).

CREATE TABLE public.diagnostic_rules (
    id uuid NOT NULL PRIMARY KEY,
    code character varying(100) NOT NULL UNIQUE,
    name character varying(255) NOT NULL,
    machine_type_id uuid NOT NULL REFERENCES public.machine_types(id),
    description text,
    conditions jsonb NOT NULL,
    potential_causes text NOT NULL,
    recommended_inspections text NOT NULL,
    base_confidence numeric(5,2) NOT NULL,
    severity_points numeric(6,2) NOT NULL DEFAULT 0,
    support_points_per_condition numeric(6,2) NOT NULL DEFAULT 0,
    persistence_points_per_hour numeric(6,2) NOT NULL DEFAULT 0,
    recurrence_points numeric(6,2) NOT NULL DEFAULT 0,
    is_enabled boolean NOT NULL DEFAULT true,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    deleted_at timestamp with time zone
);

CREATE TABLE public.diagnostic_results (
    id uuid NOT NULL PRIMARY KEY,
    diagnostic_rule_id uuid NOT NULL REFERENCES public.diagnostic_rules(id),
    machine_id uuid NOT NULL REFERENCES public.machines(id),
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    matched_alert_ids jsonb NOT NULL,
    matched_conditions jsonb NOT NULL,
    score numeric(6,2) NOT NULL,
    score_band character varying(10) NOT NULL,
    confidence numeric(5,2) NOT NULL,
    is_recurrent boolean NOT NULL DEFAULT false,
    occurrence_count_30d integer NOT NULL DEFAULT 1,
    status character varying(20) NOT NULL DEFAULT 'OPEN',
    first_raised_at timestamp with time zone NOT NULL,
    last_evaluated_at timestamp with time zone NOT NULL,
    resolved_at timestamp with time zone,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid
);
CREATE INDEX idx_diagnostic_results_machine ON public.diagnostic_results (machine_id);
CREATE INDEX idx_diagnostic_results_status ON public.diagnostic_results (status);

CREATE TABLE public.diagnostic_actions (
    id uuid NOT NULL PRIMARY KEY,
    diagnostic_result_id uuid NOT NULL REFERENCES public.diagnostic_results(id),
    description text NOT NULL,
    assigned_to uuid REFERENCES public.users(id),
    due_date date,
    status character varying(20) NOT NULL DEFAULT 'OPEN',
    completed_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid
);

CREATE TABLE public.machine_events (
    id uuid NOT NULL PRIMARY KEY,
    machine_id uuid NOT NULL REFERENCES public.machines(id),
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    event_type character varying(30) NOT NULL,
    occurred_at timestamp with time zone NOT NULL,
    title character varying(255) NOT NULL,
    description text,
    data jsonb,
    alert_id uuid REFERENCES public.alerts(id),
    diagnostic_result_id uuid REFERENCES public.diagnostic_results(id),
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX idx_machine_events_machine_occurred ON public.machine_events (machine_id, occurred_at);

CREATE TABLE public.alert_investigations (
    id uuid NOT NULL PRIMARY KEY,
    alert_id uuid NOT NULL REFERENCES public.alerts(id),
    note text NOT NULL,
    status character varying(20) NOT NULL DEFAULT 'OPEN',
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid
);

CREATE TABLE public.alert_notification_rules (
    id uuid NOT NULL PRIMARY KEY,
    name character varying(255) NOT NULL,
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    machine_id uuid REFERENCES public.machines(id),
    minimum_severity character varying(20) NOT NULL,
    channel character varying(20) NOT NULL,
    recipients jsonb NOT NULL,
    escalation_delay_minutes integer,
    is_enabled boolean NOT NULL DEFAULT true,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    deleted_at timestamp with time zone
);

CREATE TABLE public.alert_suppressions (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    scope character varying(20) NOT NULL,
    machine_id uuid REFERENCES public.machines(id),
    reason character varying(20) NOT NULL,
    notes text,
    starts_at timestamp with time zone NOT NULL,
    ends_at timestamp with time zone,
    ended_early_at timestamp with time zone,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid
);
CREATE INDEX idx_alert_suppressions_machine_window ON public.alert_suppressions (machine_id, starts_at, ends_at);

INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES
  ('f8694a02-5fb0-40ea-acf8-3c0671f39453', 'diagnostic.read', 'diagnostic', 'read', now(), now(), NULL, NULL),
  ('e7cd6b8d-503c-494d-a08b-bdb1bbaecbed', 'diagnostic.write', 'diagnostic', 'write', now(), now(), NULL, NULL),
  ('74608b1e-edac-4358-8346-8c8e94db9582', 'diagnostic.delete', 'diagnostic', 'delete', now(), now(), NULL, NULL),
  ('fc5f92d2-1f2b-4e72-801a-861046f9964d', 'alert.investigate', 'alert', 'investigate', now(), now(), NULL, NULL),
  ('3881718d-3a79-4911-9aca-5878b0a7d7f1', 'notification_rule.read', 'notification_rule', 'read', now(), now(), NULL, NULL),
  ('973b1078-b3ed-4b50-bbd5-06db1a195460', 'notification_rule.write', 'notification_rule', 'write', now(), now(), NULL, NULL),
  ('6327920c-f8b9-4f2a-ab7d-a20f2366c8fc', 'suppression.read', 'suppression', 'read', now(), now(), NULL, NULL),
  ('efd354a1-1a43-4ed7-a4d9-3f5b53b4934c', 'suppression.write', 'suppression', 'write', now(), now(), NULL, NULL);

INSERT INTO public.role_permissions (role_id, permission_id) VALUES
  -- diagnostic.read: all 6 roles (rules catalogue, results, actions, timeline/events)
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'f8694a02-5fb0-40ea-acf8-3c0671f39453'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'f8694a02-5fb0-40ea-acf8-3c0671f39453'),
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'f8694a02-5fb0-40ea-acf8-3c0671f39453'),
  ('3e07c030-3be2-41db-bfc3-3903227acc2e', 'f8694a02-5fb0-40ea-acf8-3c0671f39453'),
  ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', 'f8694a02-5fb0-40ea-acf8-3c0671f39453'),
  ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', 'f8694a02-5fb0-40ea-acf8-3c0671f39453'),
  -- diagnostic.write: SUPER_ADMIN/ORG_ADMIN/ENGINEER (create rules, raise/
  -- update diagnostic results, create/update actions)
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'e7cd6b8d-503c-494d-a08b-bdb1bbaecbed'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'e7cd6b8d-503c-494d-a08b-bdb1bbaecbed'),
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'e7cd6b8d-503c-494d-a08b-bdb1bbaecbed'),
  -- diagnostic.delete: SUPER_ADMIN/ORG_ADMIN
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', '74608b1e-edac-4358-8346-8c8e94db9582'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '74608b1e-edac-4358-8346-8c8e94db9582'),
  -- alert.investigate: SUPER_ADMIN/ORG_ADMIN/ENGINEER (write investigation notes)
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'fc5f92d2-1f2b-4e72-801a-861046f9964d'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'fc5f92d2-1f2b-4e72-801a-861046f9964d'),
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'fc5f92d2-1f2b-4e72-801a-861046f9964d'),
  -- notification_rule.read: all 6 roles
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', '3881718d-3a79-4911-9aca-5878b0a7d7f1'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '3881718d-3a79-4911-9aca-5878b0a7d7f1'),
  ('170f77bb-3f61-475b-b385-a7950331f22e', '3881718d-3a79-4911-9aca-5878b0a7d7f1'),
  ('3e07c030-3be2-41db-bfc3-3903227acc2e', '3881718d-3a79-4911-9aca-5878b0a7d7f1'),
  ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', '3881718d-3a79-4911-9aca-5878b0a7d7f1'),
  ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', '3881718d-3a79-4911-9aca-5878b0a7d7f1'),
  -- notification_rule.write: SUPER_ADMIN/ORG_ADMIN only (config, no actual sending)
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', '973b1078-b3ed-4b50-bbd5-06db1a195460'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '973b1078-b3ed-4b50-bbd5-06db1a195460'),
  -- suppression.read: all 6 roles
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', '6327920c-f8b9-4f2a-ab7d-a20f2366c8fc'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', '6327920c-f8b9-4f2a-ab7d-a20f2366c8fc'),
  ('170f77bb-3f61-475b-b385-a7950331f22e', '6327920c-f8b9-4f2a-ab7d-a20f2366c8fc'),
  ('3e07c030-3be2-41db-bfc3-3903227acc2e', '6327920c-f8b9-4f2a-ab7d-a20f2366c8fc'),
  ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', '6327920c-f8b9-4f2a-ab7d-a20f2366c8fc'),
  ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', '6327920c-f8b9-4f2a-ab7d-a20f2366c8fc'),
  -- suppression.write: SUPER_ADMIN/ORG_ADMIN/ENGINEER (affects live alerting + machine status)
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'efd354a1-1a43-4ed7-a4d9-3f5b53b4934c'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'efd354a1-1a43-4ed7-a4d9-3f5b53b4934c'),
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'efd354a1-1a43-4ed7-a4d9-3f5b53b4934c');
