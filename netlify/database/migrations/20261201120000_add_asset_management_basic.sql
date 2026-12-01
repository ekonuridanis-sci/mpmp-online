-- Basic Asset Management (EAM) batch, per the user's choice ("Assets versi
-- dasar"). The original backend's STEP13 asset module is a 14-table
-- subsystem (assets, criticality assessments, specifications,
-- relationships/BOM graph, identifiers, documents with checksummed file
-- storage, warranties, service contracts, calibration records, spare-part
-- links, lifecycle events, costs, change history, bulk-import batches).
-- This migration deliberately ports only a basic subset: the asset
-- register itself, specifications, documents (as metadata references, not
-- real file storage), warranties and costs. Everything else is left for a
-- future batch if ever requested.
--
-- Disclosed simplifications vs. the original Asset model (documented here
-- and in the route handlers):
-- - assets.criticality is directly settable through the API here. The
--   original treats it as a read-only display cache written only by a
--   separate AssetCriticalityAssessment scoring/versioning table (13
--   fields, its own workflow) -- that table is out of scope for this
--   batch, so there is no scoring engine to cache a value from.
-- - assets drops data_tag_id (STEP11 instrument/sensor integration --
--   no data_tags table exists in this ported schema).
-- - asset_specifications drops the original's versioning (status/version/
--   supersedes_id, one-ACTIVE-row-per-code partial unique index): rows
--   are simply appended here; the UI shows the most recent by
--   effective_date rather than enforcing a single active version.
-- - asset_documents is a metadata reference, not real file storage: it
--   drops filename/content_type/file_size_bytes/checksum/stored_path and
--   the whole checksum+disk-path convention the original reuses from its
--   maintenance-attachment service, replacing them with a single
--   reference_url text field (e.g. a link to wherever the file actually
--   lives). It also drops the original's versioning (status/version/
--   supersedes_id) for the same reason as specifications above.
-- - asset_warranties drops status_computed_at's backing job: status
--   (ACTIVE/EXPIRING/EXPIRED/UNKNOWN) is computed on read from
--   start_date/end_date in the route handler, not written by a scheduled
--   job, so no column is needed for it at all.
-- - asset_costs is ported close to 1:1 (it was already "foundation only,
--   no automatic rollup" in the original).
-- - AssetRelationship (BOM/dependency graph), AssetIdentifier (secondary
--   codes), AssetServiceContract, CalibrationRecord, AssetSparePart,
--   AssetLifecycleEvent, AssetChangeHistory and the AssetImportBatch/Row
--   bulk-import pipeline are all NOT included in this batch.

CREATE TABLE public.assets (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    site_id uuid REFERENCES public.sites(id),
    area_id uuid REFERENCES public.areas(id),
    parent_asset_id uuid REFERENCES public.assets(id),
    machine_id uuid REFERENCES public.machines(id),
    asset_code character varying(100) NOT NULL,
    asset_name character varying(255) NOT NULL,
    asset_type character varying(20) NOT NULL,
    asset_category character varying(150),
    manufacturer character varying(255),
    model character varying(255),
    serial_number character varying(255),
    year_manufactured integer,
    installation_date date,
    commissioning_date date,
    location character varying(500),
    status character varying(20) NOT NULL DEFAULT 'UNKNOWN',
    criticality character varying(20),
    description text,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    deleted_at timestamp with time zone,
    UNIQUE (organization_id, asset_code)
);
CREATE INDEX idx_assets_org_type ON public.assets (organization_id, asset_type);
CREATE INDEX idx_assets_parent ON public.assets (parent_asset_id);
CREATE INDEX idx_assets_machine ON public.assets (machine_id);

CREATE TABLE public.asset_specifications (
    id uuid NOT NULL PRIMARY KEY,
    asset_id uuid NOT NULL REFERENCES public.assets(id),
    specification_code character varying(150) NOT NULL,
    specification_name character varying(255) NOT NULL,
    value character varying(500) NOT NULL,
    unit character varying(50),
    source character varying(255),
    effective_date date NOT NULL,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid
);
CREATE INDEX idx_asset_specifications_asset ON public.asset_specifications (asset_id, specification_code);

CREATE TABLE public.asset_documents (
    id uuid NOT NULL PRIMARY KEY,
    asset_id uuid NOT NULL REFERENCES public.assets(id),
    document_type character varying(30) NOT NULL,
    title character varying(255) NOT NULL,
    description text,
    reference_url character varying(1000),
    effective_date date,
    expiry_date date,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid
);
CREATE INDEX idx_asset_documents_asset ON public.asset_documents (asset_id);

CREATE TABLE public.asset_warranties (
    id uuid NOT NULL PRIMARY KEY,
    asset_id uuid NOT NULL REFERENCES public.assets(id),
    provider character varying(255) NOT NULL,
    warranty_type character varying(100) NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    coverage text,
    terms text,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid
);
CREATE INDEX idx_asset_warranties_asset ON public.asset_warranties (asset_id);

CREATE TABLE public.asset_costs (
    id uuid NOT NULL PRIMARY KEY,
    asset_id uuid NOT NULL REFERENCES public.assets(id),
    cost_type character varying(20) NOT NULL,
    description character varying(255),
    amount numeric(16,4) NOT NULL,
    currency character varying(3) NOT NULL DEFAULT 'USD',
    incurred_at timestamp with time zone NOT NULL,
    related_work_order_id uuid REFERENCES public.work_orders(id),
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid
);
CREATE INDEX idx_asset_costs_asset ON public.asset_costs (asset_id, cost_type);

INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES
  ('e3c2b9b2-5a1e-4f3a-9d4e-2b3c4d5e6f01', 'asset.read', 'asset', 'read', now(), now(), NULL, NULL),
  ('e3c2b9b2-5a1e-4f3a-9d4e-2b3c4d5e6f02', 'asset.write', 'asset', 'write', now(), now(), NULL, NULL),
  ('e3c2b9b2-5a1e-4f3a-9d4e-2b3c4d5e6f03', 'asset.delete', 'asset', 'delete', now(), now(), NULL, NULL);

INSERT INTO public.role_permissions (role_id, permission_id) VALUES
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'e3c2b9b2-5a1e-4f3a-9d4e-2b3c4d5e6f01'), -- SUPER_ADMIN read
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'e3c2b9b2-5a1e-4f3a-9d4e-2b3c4d5e6f01'), -- ORG_ADMIN read
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'e3c2b9b2-5a1e-4f3a-9d4e-2b3c4d5e6f01'), -- ENGINEER read
  ('3e07c030-3be2-41db-bfc3-3903227acc2e', 'e3c2b9b2-5a1e-4f3a-9d4e-2b3c4d5e6f01'), -- OPERATOR read
  ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', 'e3c2b9b2-5a1e-4f3a-9d4e-2b3c4d5e6f01'), -- MAINTENANCE read
  ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', 'e3c2b9b2-5a1e-4f3a-9d4e-2b3c4d5e6f01'), -- VIEWER read
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'e3c2b9b2-5a1e-4f3a-9d4e-2b3c4d5e6f02'), -- SUPER_ADMIN write
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'e3c2b9b2-5a1e-4f3a-9d4e-2b3c4d5e6f02'), -- ORG_ADMIN write
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'e3c2b9b2-5a1e-4f3a-9d4e-2b3c4d5e6f02'), -- ENGINEER write
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'e3c2b9b2-5a1e-4f3a-9d4e-2b3c4d5e6f03'), -- SUPER_ADMIN delete
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'e3c2b9b2-5a1e-4f3a-9d4e-2b3c4d5e6f03'); -- ORG_ADMIN delete
