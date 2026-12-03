-- Asset Management (EAM) extensions (batch 10). The prior basic-EAM batch
-- (20261201120000) explicitly deferred 9 of the original STEP13 model's 14
-- tables and documented them in its own header comment. This batch closes
-- most of that gap: asset_relationships (BOM/dependency), a real
-- criticality-assessment history table, asset_identifiers (QR/barcode/
-- RFID/serial), service_contracts, calibration_records, asset_spare_parts,
-- and asset_lifecycle_events. The original Python source for this module
-- does not exist in this checkout, so claude/MPMP_STEP13_Delivery_Report.md
-- is the sole design reference (same situation every prior batch has been
-- in for its own ported module).
--
-- Disclosed deviations from the documented STEP13 design:
--
-- 1. No separate asset_change_history table. The original keeps one
--    *in addition to* the generic audit_logs table every mutation also
--    writes to (its own §12 point 7: "additional to, not instead of").
--    This port only has the generic audit_logs table (shipped in the base
--    schema) and no per-mutation write-through from every asset route --
--    writeAuditLog() is called only from the two most consequential new
--    actions this batch adds (replace, decommission), not from every
--    create/update across all 7 new sub-resources. A full change-history
--    table is left for a future pass if ever requested.
--
-- 2. No bulk CSV import pipeline (asset_import_batch/asset_import_row,
--    upload->validate->approve->execute). This is a substantial, separate
--    feature or its own right and is deferred whole, same as the prior
--    batch's own `/assets/import` omission -- not newly introduced here.
--
-- 3. Permissions are NOT split into the original's 12 granular strings
--    (asset_relationship.manage, asset_document.manage,
--    asset_criticality.manage, asset_lifecycle.manage, asset_cost.view,
--    asset_cost.edit, asset.admin, etc). This batch adds exactly ONE new
--    permission, asset.decommission (a genuinely consequential,
--    override-gated workflow), and routes every other new action through
--    the existing asset.read/asset.write/asset.delete trio from the prior
--    batch. A finer-grained permission model is a bigger RBAC change than
--    this batch's scope and can be added later without a schema change
--    (permissions are just rows).
--
-- 4. asset_relationships supports create + end, but NOT the original's
--    "edit with versioning" (replacing an existing relationship for the
--    same triple supersedes the old row with status=SUPERSEDED and
--    version+1). Only two transitions exist here: a new ACTIVE row is
--    created fresh, and POST .../end flips status to ENDED on the SAME
--    row (the original's own "plain lifecycle transition, no versioning"
--    case, per its §6). A relationship that needs to change type is
--    ended and a new one created, two explicit calls instead of one
--    atomic supersede -- simpler, more scope-trimmed, but still never
--    mutates a row's meaning in place without a status change recording
--    it happened.
--
-- 5. Gap closure (touches the prior batch's own asset routes): the prior
--    batch's own migration said plainly that `assets.criticality` was
--    "directly settable through the API here" only because "that table
--    [the assessment history] is out of scope for this batch". That
--    table now exists, so `criticality` stops being a free-text field on
--    POST/PATCH /assets -- it is set ONLY by POST .../criticality
--    (creating a dated, `criteria`-documented assessment), matching the
--    original's own discipline exactly ("Asset.criticality starts None
--    even for an asset named like a critical system; only
--    create_criticality_assessment() ... ever sets it"). The column
--    itself is unchanged (still a plain varying(20) cache on `assets`,
--    not recomputed on every read) -- only who is allowed to write it
--    changes.
--
-- 6. asset_identifiers reuses the original's own hard-won lesson (its
--    §3): a blanket UNIQUE(identifier_type, value) is wrong because
--    asset_code is only unique *per organization*, not globally, while a
--    QR/barcode/RFID/serial value genuinely should be globally unique.
--    This port goes straight to the partial-unique-index fix the
--    original arrived at only after a live bug, rather than
--    re-discovering the same bug here.
--
-- 7. No QR/barcode image generation -- a stored identifier value only,
--    same explicit scope line as the original.
--
-- 8. health-profile and risk-foundation are trivial by design, not a
--    simplification: the original's own services ALWAYS return
--    health_score=None / risk_score=None with a documented reason (no
--    scoring engine exists anywhere in that codebase either) -- this is
--    therefore a faithful 1:1 port of an intentionally-always-null
--    contract, not a cut corner.
--
-- 9. asset_spare_parts links to the existing `spare_parts` catalogue
--    table (shipped in an earlier batch) rather than re-creating a parts
--    catalogue -- the original's own design never duplicated STEP8's
--    spare-parts table either (its §17 demo data explicitly reuses a
--    real STEP8 part).
--
-- 10. Decommission-blocker checks cover open work_orders and open
--     maintenance_requests (by the asset's linked machine_id) and
--     dependent assets (parent_asset_id children, or an ACTIVE
--     DEPENDS_ON relationship naming this asset) -- the three blocker
--     categories this schema can actually support. The original also
--     checks "a still-ACTIVE linked sensor tag"; no data_tag_id concept
--     exists on `assets` in this ported schema (dropped in the prior
--     batch), so that specific check is not reproduced.

CREATE TABLE public.asset_relationships (
    id uuid NOT NULL PRIMARY KEY,
    asset_id uuid NOT NULL REFERENCES public.assets(id),
    related_asset_id uuid NOT NULL REFERENCES public.assets(id),
    relationship_type character varying(20) NOT NULL,
    status character varying(20) NOT NULL DEFAULT 'ACTIVE',
    notes text,
    effective_from date NOT NULL DEFAULT CURRENT_DATE,
    ended_at timestamp with time zone,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    CONSTRAINT chk_asset_relationship_not_self CHECK (asset_id != related_asset_id)
);
CREATE INDEX idx_asset_relationships_asset ON public.asset_relationships (asset_id, status);
CREATE INDEX idx_asset_relationships_related ON public.asset_relationships (related_asset_id, status);

CREATE TABLE public.asset_criticality_assessments (
    id uuid NOT NULL PRIMARY KEY,
    asset_id uuid NOT NULL REFERENCES public.assets(id),
    criticality_level character varying(20) NOT NULL,
    score numeric(6,2),
    criteria text NOT NULL,
    assessed_by uuid,
    assessed_at timestamp with time zone NOT NULL DEFAULT now(),
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid
);
CREATE INDEX idx_asset_criticality_assessments_asset ON public.asset_criticality_assessments (asset_id, assessed_at DESC);

CREATE TABLE public.asset_identifiers (
    id uuid NOT NULL PRIMARY KEY,
    asset_id uuid NOT NULL REFERENCES public.assets(id),
    identifier_type character varying(20) NOT NULL,
    value character varying(255) NOT NULL,
    is_primary boolean NOT NULL DEFAULT false,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid
);
CREATE INDEX idx_asset_identifiers_asset ON public.asset_identifiers (asset_id);
-- See deviation #6: ASSET_CODE values are only unique per organization
-- (already enforced by assets.uq_assets_org_code) -- only the other
-- identifier types are enforced globally unique here.
CREATE UNIQUE INDEX uq_asset_identifiers_value ON public.asset_identifiers (identifier_type, value) WHERE identifier_type != 'ASSET_CODE';

CREATE TABLE public.service_contracts (
    id uuid NOT NULL PRIMARY KEY,
    asset_id uuid NOT NULL REFERENCES public.assets(id),
    provider character varying(255) NOT NULL,
    contract_type character varying(100) NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    coverage text,
    cost numeric(16,4),
    currency character varying(3) NOT NULL DEFAULT 'USD',
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid
);
CREATE INDEX idx_service_contracts_asset ON public.service_contracts (asset_id);

CREATE TABLE public.calibration_records (
    id uuid NOT NULL PRIMARY KEY,
    asset_id uuid NOT NULL REFERENCES public.assets(id),
    calibrated_by character varying(255),
    calibration_date date NOT NULL,
    next_due_date date,
    result_status character varying(20) NOT NULL,
    standard_used character varying(255),
    certificate_reference character varying(255),
    notes text,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid
);
CREATE INDEX idx_calibration_records_asset ON public.calibration_records (asset_id, calibration_date DESC);

CREATE TABLE public.asset_spare_parts (
    id uuid NOT NULL PRIMARY KEY,
    asset_id uuid NOT NULL REFERENCES public.assets(id),
    spare_part_id uuid NOT NULL REFERENCES public.spare_parts(id),
    quantity_required numeric(14,3) NOT NULL DEFAULT 1,
    notes text,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid
);
CREATE INDEX idx_asset_spare_parts_asset ON public.asset_spare_parts (asset_id);

CREATE TABLE public.asset_lifecycle_events (
    id uuid NOT NULL PRIMARY KEY,
    asset_id uuid NOT NULL REFERENCES public.assets(id),
    event_type character varying(30) NOT NULL,
    event_date date NOT NULL,
    description text,
    performed_by character varying(255),
    related_work_order_id uuid REFERENCES public.work_orders(id),
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid
);
CREATE INDEX idx_asset_lifecycle_events_asset ON public.asset_lifecycle_events (asset_id, event_date DESC);

INSERT INTO public.permissions (id, code, resource, action, created_at, updated_at, created_by, updated_by) VALUES
  ('e3c2b9b2-5a1e-4f3a-9d4e-2b3c4d5e6f04', 'asset.decommission', 'asset', 'decommission', now(), now(), NULL, NULL);

INSERT INTO public.role_permissions (role_id, permission_id) VALUES
  ('8b3c059c-39ac-436d-9ae6-34a68101e594', 'e3c2b9b2-5a1e-4f3a-9d4e-2b3c4d5e6f04'), -- SUPER_ADMIN
  ('97a68d43-d92b-4c18-ba7d-42bd4f9e7683', 'e3c2b9b2-5a1e-4f3a-9d4e-2b3c4d5e6f04'), -- ORG_ADMIN
  ('170f77bb-3f61-475b-b385-a7950331f22e', 'e3c2b9b2-5a1e-4f3a-9d4e-2b3c4d5e6f04'); -- ENGINEER
