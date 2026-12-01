-- Adds the tables needed for the next batch of ported modules: Fuel
-- catalogue, Spare Parts and Technicians (master data referenced by
-- Maintenance). Sites and Areas already have their own tables and
-- permission codes from the initial migration -- this file only adds
-- what's genuinely missing.
--
-- Deliberate simplifications vs. the original Python models (disclosed):
-- - fuel_properties.unit is a plain text column, not a foreign key into
--   `units`/`unit_dimensions` -- this ported schema's `units` table only
--   has 5 seed rows (kg, t, MJ, GJ, kcal) and the original's unit-dimension
--   validation machinery was never ported, so a free-text unit (e.g.
--   "MJ/kg") is honest about what this table actually enforces.
-- - No asset_spare_parts / asset_* linkage tables: the full Asset/EAM
--   subsystem (13+ tables: specifications, relationships/BOM, documents,
--   warranty, calibration, costs, lifecycle, bulk import) is far larger
--   than what this batch covers and is out of scope here.

CREATE TABLE public.fuel_types (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid REFERENCES public.organizations(id),
    code character varying(50) NOT NULL,
    name character varying(255) NOT NULL,
    description text,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    deleted_at timestamp with time zone
);
CREATE INDEX idx_fuel_types_organization_id ON public.fuel_types (organization_id);

CREATE TABLE public.fuel_properties (
    id uuid NOT NULL PRIMARY KEY,
    fuel_type_id uuid NOT NULL REFERENCES public.fuel_types(id),
    organization_id uuid REFERENCES public.organizations(id),
    property_type character varying(30) NOT NULL,
    value numeric(18,6) NOT NULL,
    unit character varying(50) NOT NULL,
    source character varying(255) NOT NULL,
    source_reference character varying(500),
    effective_date date NOT NULL,
    expiry_date date,
    is_active boolean NOT NULL DEFAULT true,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    deleted_at timestamp with time zone
);
CREATE INDEX idx_fuel_properties_fuel_type_id ON public.fuel_properties (fuel_type_id);

CREATE TABLE public.spare_parts (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    part_number character varying(100) NOT NULL,
    name character varying(255) NOT NULL,
    category character varying(100),
    machine_type_id uuid REFERENCES public.machine_types(id),
    unit character varying(50) NOT NULL,
    min_stock numeric(14,3) NOT NULL DEFAULT 0,
    max_stock numeric(14,3),
    current_stock numeric(14,3) NOT NULL DEFAULT 0,
    reorder_point numeric(14,3) NOT NULL DEFAULT 0,
    unit_cost numeric(14,4),
    currency character varying(3) NOT NULL DEFAULT 'USD',
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    deleted_at timestamp with time zone,
    CONSTRAINT uq_spare_parts_org_part_number UNIQUE (organization_id, part_number)
);

CREATE TABLE public.technicians (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES public.organizations(id),
    code character varying(50) NOT NULL,
    name character varying(255) NOT NULL,
    team character varying(100),
    department character varying(100),
    skill_category character varying(100),
    skill_level character varying(30) NOT NULL DEFAULT 'TECHNICIAN',
    certification character varying(255),
    certification_expiry date,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    deleted_at timestamp with time zone,
    CONSTRAINT uq_technicians_org_code UNIQUE (organization_id, code)
);

-- Fuel permission codes (sites/areas already have their own from the
-- initial migration; spare parts & technicians reuse maintenance.read/write
-- per the original api/v1/maintenance_masters.py). Grant pattern matches
-- every other resource: .read to all 6 seed roles, .write to
-- SUPER_ADMIN/ORG_ADMIN/ENGINEER, .delete to SUPER_ADMIN/ORG_ADMIN only.
INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES
  ('b1e1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e01', 'fuel.read', 'fuel', 'read', now(), now(), NULL, NULL),
  ('b1e1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e02', 'fuel.write', 'fuel', 'write', now(), now(), NULL, NULL),
  ('b1e1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e03', 'fuel.delete', 'fuel', 'delete', now(), now(), NULL, NULL);

INSERT INTO public.role_permissions (role_id, permission_id) VALUES
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'b1e1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e01'), -- SUPER_ADMIN read
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'b1e1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e01'), -- ORG_ADMIN read
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'b1e1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e01'), -- ENGINEER read
  ('3e07c030-3be2-41db-bfc3-3903227acc2e', 'b1e1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e01'), -- OPERATOR read
  ('a3a94b84-dc7f-4bc2-978d-098e65ff58b5', 'b1e1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e01'), -- MAINTENANCE read
  ('c4d6267a-214f-4ea0-ae12-aa729298b8e4', 'b1e1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e01'), -- VIEWER read
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'b1e1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e02'), -- SUPER_ADMIN write
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'b1e1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e02'), -- ORG_ADMIN write
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'b1e1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e02'), -- ENGINEER write
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'b1e1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e03'), -- SUPER_ADMIN delete
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'b1e1a8a1-3f8e-4f2f-9c3d-1a2b3c4d5e03'); -- ORG_ADMIN delete
