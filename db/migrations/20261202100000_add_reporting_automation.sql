-- Batch 7: Reporting Automation (ported, heavily simplified, from the
-- original backend's STEP10 models/reporting.py: ReportDefinition,
-- ReportArchive, ReportSchedule).
--
-- Collision check performed before finalizing this migration (per the
-- house rule established after the batch-5 audit_logs incident): grepped
-- every prior migration file for report_definitions/report_archives/
-- report_schedules and for the permission code 'report.schedule' -- none
-- exist yet. HOWEVER the base init migration
-- (20261201060000_init_schema_and_seed.sql) already ships three
-- permissions this module needs: 'report.read' (id 57353d75-aff7-4174-
-- be9a-4f39f161d366, granted to all 6 roles), 'report.write' (id
-- 357d0123-e00b-4070-8e11-69d80140da4e, granted to SUPER_ADMIN/ORG_ADMIN
-- only) and 'report.delete' (id 3f52d039-becd-4c0a-9937-fa0bdfc758ea,
-- granted to SUPER_ADMIN/ORG_ADMIN only) -- these are REUSED below, not
-- recreated, and happen to match the exact read/write/delete split this
-- batch would have designed anyway. Only 'report.schedule' is new.
--
-- Disclosed deviations from the original STEP10 design:
-- 1. No PDF/XLSX/CSV file-rendering PIPELINE exists in the original sense
--    (app/reporting/providers.py fanning out to ~9 different domain
--    services, app/reporting/renderers.py, on-disk storage_reference +
--    sha256 checksum). Instead, report_archives.content stores the
--    resolved dataset as JSONB directly -- the "number snapshot" the
--    original protects via storage_reference + checksum, just inline
--    instead of on disk (this platform has no persistent file storage
--    anywhere, same constraint already documented for asset_documents).
--    XLSX and CSV are still real, downloadable files: the download route
--    converts the stored JSONB content into a workbook/CSV ON REQUEST
--    using the exceljs library already used by the existing per-machine
--    /machines/{id}/report.xlsx route -- regenerated from the stored
--    snapshot each time, never re-querying live data, so a downloaded
--    file always matches what GET .../data shows. PDF is NOT supported
--    (no PDF-rendering library anywhere in this ported platform).
-- 2. ReportType is trimmed from 11 values to 6: PERFORMANCE, ENERGY,
--    EMISSION, ALERT, DIAGNOSTIC, MAINTENANCE -- the report types whose
--    underlying numbers this ported platform actually has (dropped:
--    CONDITION, RELIABILITY, MACHINE, SITE, ORGANIZATION, CUSTOM --
--    RELIABILITY in particular has no backing module in this platform at
--    all).
-- 3. DashboardScopeType is trimmed from 4 values to 2: ORGANIZATION and
--    MACHINE (dropped SITE and MACHINE_TYPE scoping -- this ported
--    platform's own dashboard/energy/emission summary routes only ever
--    scope by organization or expose a flat machine list, never a
--    site/machine-type rollup, so a report scope follows the same two
--    options those pages already offer).
-- 4. report_definitions.status collapses the original's DRAFT/ACTIVE/
--    INACTIVE/ARCHIVED four-state status into a single is_enabled
--    boolean (a definition is either usable or not -- no draft/archive
--    workflow is modeled).
-- 5. Period presets are a fixed, real-date-math set of 6 values
--    (LAST_7_DAYS/LAST_30_DAYS/LAST_90_DAYS/MONTH_TO_DATE/
--    QUARTER_TO_DATE/YEAR_TO_DATE) computed directly in TypeScript,
--    replacing the original's app/calculations/aggregation.PeriodPreset
--    module (which also supports an explicit CUSTOM start/end and more
--    presets) and its free-text period_logic field. report_schedules
--    drops ReportScheduleFrequency.CUSTOM entirely (it required an extra
--    scope_parameters.custom_interval_days escape hatch this batch does
--    not reproduce) -- DAILY/WEEKLY/MONTHLY/QUARTERLY/YEARLY only.
-- 6. report_schedules.scope_parameters (a generic JSONB catch-all for
--    scope_type/organization_id/site_id/machine_id/machine_type_id/
--    extra_parameters in the original) is flattened into real columns
--    (scope_type, machine_id, organization_id) since scope is the only
--    part of it this batch actually uses -- no site/machine_type scoping,
--    per point 3, and no extra_parameters escape hatch.
-- 7. report_schedules.recipients is stored, honestly, but NOTHING in this
--    codebase ever emails it -- same documented gap as
--    alert_notification_rules (batch 6) and the original's own
--    AlertNotificationRule (STEP7).
-- 8. There is no background worker/cron anywhere that reads
--    report_schedules.next_run and fires on its own -- exactly like the
--    original. next_run/last_run are real bookkeeping (computed with
--    genuine calendar-aware date math, mirroring the original's
--    compute_next_run()), but POST /report-schedules/{id}/run-now is the
--    only thing that actually generates and archives a report, matching
--    the original's own documented limitation.
-- 9. report_archives.status only ever reaches COMPLETED or FAILED (no
--    GENERATING row is ever left behind) because generation is fully
--    synchronous within one request -- there is no background job queue
--    in this platform to generate asynchronously in the first place.

CREATE TABLE public.report_definitions (
    id uuid NOT NULL PRIMARY KEY,
    report_code character varying(100) NOT NULL UNIQUE,
    report_name character varying(255) NOT NULL,
    description text,
    report_type character varying(20) NOT NULL,
    scope_type character varying(20) NOT NULL,
    default_period character varying(20) NOT NULL,
    default_format character varying(10) NOT NULL DEFAULT 'XLSX',
    is_enabled boolean NOT NULL DEFAULT true,
    organization_id uuid REFERENCES public.organizations(id),
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    deleted_at timestamp with time zone
);

CREATE TABLE public.report_archives (
    id uuid NOT NULL PRIMARY KEY,
    report_definition_id uuid REFERENCES public.report_definitions(id),
    report_type character varying(20) NOT NULL,
    scope_type character varying(20) NOT NULL,
    organization_id uuid REFERENCES public.organizations(id),
    machine_id uuid REFERENCES public.machines(id),
    period_preset character varying(20) NOT NULL,
    period_start date NOT NULL,
    period_end date NOT NULL,
    content jsonb NOT NULL,
    status character varying(20) NOT NULL DEFAULT 'COMPLETED',
    error_message text,
    report_version integer NOT NULL DEFAULT 1,
    superseded_by_id uuid REFERENCES public.report_archives(id),
    regenerated_from_id uuid REFERENCES public.report_archives(id),
    is_demo boolean NOT NULL DEFAULT false,
    generated_at timestamp with time zone NOT NULL DEFAULT now(),
    generated_by uuid REFERENCES public.users(id)
);
CREATE INDEX idx_report_archives_org_type ON public.report_archives (organization_id, report_type);
CREATE INDEX idx_report_archives_definition ON public.report_archives (report_definition_id);

CREATE TABLE public.report_schedules (
    id uuid NOT NULL PRIMARY KEY,
    report_definition_id uuid NOT NULL REFERENCES public.report_definitions(id),
    name character varying(255) NOT NULL,
    frequency character varying(20) NOT NULL,
    period_preset character varying(20) NOT NULL,
    format character varying(10) NOT NULL DEFAULT 'XLSX',
    recipients jsonb NOT NULL DEFAULT '[]',
    scope_type character varying(20) NOT NULL,
    machine_id uuid REFERENCES public.machines(id),
    organization_id uuid REFERENCES public.organizations(id),
    status character varying(20) NOT NULL DEFAULT 'ACTIVE',
    next_run timestamp with time zone,
    last_run timestamp with time zone,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    deleted_at timestamp with time zone
);
CREATE INDEX idx_report_schedules_org_status ON public.report_schedules (organization_id, status);

-- Only one new permission -- report.read/report.write/report.delete already
-- exist in the base schema (see header comment) and are reused as-is.
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES
  ('b0a2d9f1-6c3e-4f7a-9d1b-2e5c8a4f6b91', 'report.schedule', 'report', 'schedule', now(), now(), NULL, NULL);

-- report.schedule: SUPER_ADMIN, ORG_ADMIN, ENGINEER (same tier as
-- diagnostic.write/alert.investigate/suppression.write from batch 6).
INSERT INTO public.role_permissions (role_id, permission_id) VALUES
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'b0a2d9f1-6c3e-4f7a-9d1b-2e5c8a4f6b91'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'b0a2d9f1-6c3e-4f7a-9d1b-2e5c8a4f6b91'),
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'b0a2d9f1-6c3e-4f7a-9d1b-2e5c8a4f6b91');
