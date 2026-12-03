-- Fifth module batch: Audit Trail + a basic Data Sources/Data Tags
-- catalogue, per the user's choice ("Audit Trail & Data Tags/Sources").
--
-- AUDIT TRAIL -- CORRECTION vs. this migration's first (failed) attempt:
-- the base init migration (20261201060000) already ships an audit_logs
-- table AND audit.read/write/delete permission rows (already granted:
-- SUPER_ADMIN/ORG_ADMIN get all three, ENGINEER gets audit.read) -- this
-- was discovered only when the first deploy of this batch failed with
-- "relation audit_logs already exists". This migration does NOT recreate
-- that table or those permissions; it only adds the data_sources/
-- data_tags catalogue and its own integration.* permissions. The
-- application code (lib/server/audit.ts, serializers, the audit-logs
-- route and page) was rewritten to match the EXISTING audit_logs schema:
-- actor_id (not actor_user_id), organization_id (present directly, so
-- scoping needs no join through users), action varchar(80), entity_type
-- varchar(60), entity_id, old_values/new_values (json, not jsonb),
-- reason varchar(500), created_at/updated_at/created_by/updated_by (no
-- separate "timestamp" column, no ip_address column).
--
-- The original's audit_logs table is written from a `write_audit_log()`
-- call sprinkled across every mutating endpoint in the whole backend.
-- This batch wires write calls into the NEW routes it adds (data
-- sources, data tags) only -- it does NOT retroactively instrument the
-- dozens of routes already shipped in the previous four batches (users,
-- organizations, sites, areas, fuel, spare parts, technicians, work
-- orders, alert rules, condition rules, failure events, maintenance
-- recommendations, manual overrides, assets and their sub-resources).
-- Retrofitting all of those is a large, cross-cutting change of its own
-- and is left for a future batch if wanted -- the audit log will start
-- out near-empty (whatever test/demo data already exists) and grow only
-- from here forward.
--
-- DATA SOURCES / DATA TAGS -- disclosed scope: the original's STEP11 "IoT,
-- SCADA & Real-Time Data Integration Engine" is a full live-ingestion
-- pipeline (raw_measurements append-only ledger, timestamp/range/quality
-- validation, unit conversion, duplicate detection, protocol connectors
-- for MQTT/OPC-UA/Modbus/SCADA/PLC, AES/Fernet-encrypted credential
-- storage, connection testing, source-priority conflict resolution,
-- sensor-freshness alerting, and an integration-health/data-quality-events
-- monitoring surface). None of that pipeline exists in this ported
-- platform (there is no connector runtime to feed it), so this migration
-- ports only the REGISTRY/CATALOGUE half: data_sources and data_tags as
-- reference/documentation rows an engineer fills in by hand, recording
-- what an external signal is and which machine+parameter it corresponds
-- to -- not a live, polling connection.
-- Specifically NOT included: data_source_connections (protocol/network
-- config), data_source_credentials (encrypted secrets), connection
-- testing, raw_measurements/ingestion pipeline, tag_mappings (this
-- ported data_tags table carries machine_id/parameter_id directly rather
-- than through a separate versioned mapping table -- a deliberate
-- consolidation, since there is no live validation pipeline that would
-- need a mapping's own independent version history), sensor-freshness
-- alert_rule_id, and the integration-health/data-quality-events
-- monitoring endpoints (nothing is actually flowing to monitor).

CREATE TABLE public.data_sources (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    site_id uuid REFERENCES public.sites(id),
    area_id uuid REFERENCES public.areas(id),
    machine_id uuid REFERENCES public.machines(id),
    source_code character varying(100) NOT NULL UNIQUE,
    source_name character varying(255) NOT NULL,
    source_type character varying(20) NOT NULL,
    description text,
    status character varying(20) NOT NULL DEFAULT 'ACTIVE',
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    deleted_at timestamp with time zone
);
CREATE INDEX idx_data_sources_org ON public.data_sources (organization_id);

CREATE TABLE public.data_tags (
    id uuid NOT NULL PRIMARY KEY,
    data_source_id uuid NOT NULL REFERENCES public.data_sources(id),
    tag_code character varying(150) NOT NULL,
    tag_name character varying(255) NOT NULL,
    machine_id uuid REFERENCES public.machines(id),
    parameter_id uuid REFERENCES public.parameter_definitions(id),
    external_tag character varying(500),
    description text,
    data_type character varying(20) NOT NULL,
    unit character varying(50),
    raw_unit character varying(50),
    scale_factor numeric(18,8) NOT NULL DEFAULT 1.0,
    "offset" numeric(18,8) NOT NULL DEFAULT 0.0,
    status character varying(20) NOT NULL DEFAULT 'ACTIVE',
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    deleted_at timestamp with time zone,
    UNIQUE (data_source_id, tag_code)
);

INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES
  ('f4d3c0c3-6b2f-4a3b-8e5f-3c4d5e6f7a02', 'integration.read', 'integration', 'read', now(), now(), NULL, NULL),
  ('f4d3c0c3-6b2f-4a3b-8e5f-3c4d5e6f7a03', 'integration.write', 'integration', 'write', now(), now(), NULL, NULL),
  ('f4d3c0c3-6b2f-4a3b-8e5f-3c4d5e6f7a04', 'integration.delete', 'integration', 'delete', now(), now(), NULL, NULL);

INSERT INTO public.role_permissions (role_id, permission_id) VALUES
  -- integration.read: all 6 roles
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'f4d3c0c3-6b2f-4a3b-8e5f-3c4d5e6f7a02'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'f4d3c0c3-6b2f-4a3b-8e5f-3c4d5e6f7a02'),
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'f4d3c0c3-6b2f-4a3b-8e5f-3c4d5e6f7a02'),
  ('3e07c030-3be2-41db-bfc3-3903227acc2e', 'f4d3c0c3-6b2f-4a3b-8e5f-3c4d5e6f7a02'),
  ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', 'f4d3c0c3-6b2f-4a3b-8e5f-3c4d5e6f7a02'),
  ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', 'f4d3c0c3-6b2f-4a3b-8e5f-3c4d5e6f7a02'),
  -- integration.write: SUPER_ADMIN/ORG_ADMIN/ENGINEER
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'f4d3c0c3-6b2f-4a3b-8e5f-3c4d5e6f7a03'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'f4d3c0c3-6b2f-4a3b-8e5f-3c4d5e6f7a03'),
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'f4d3c0c3-6b2f-4a3b-8e5f-3c4d5e6f7a03'),
  -- integration.delete: SUPER_ADMIN/ORG_ADMIN
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'f4d3c0c3-6b2f-4a3b-8e5f-3c4d5e6f7a04'),
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'f4d3c0c3-6b2f-4a3b-8e5f-3c4d5e6f7a04');
