-- Fuel & Energy Pricing + Emission Factor Administration.
--
-- Context: STEP29's Decision Support Phase C delivery report disclosed
-- "energy_impact/emission_impact are ALWAYS unavailable... no
-- fuel_prices/energy_prices/emission_factors master data exists yet" as
-- a known gap. On investigation before building this batch, that
-- disclosure turned out to be only half right: `emission_factors` has
-- existed since the very first migration (20261201060000), seeded with
-- 3 demo rows, and the emission calculation engine (`emission_v1.ts`)
-- already computes a real EMISSION_CO2E KPI from it during every
-- measurement batch calculation -- it was simply never given an API,
-- an admin UI, or a link to the real Fuel Catalogue (`fuel_types`), so
-- nobody could manage it and the earlier disclosure assumed it absent
-- without checking the full schema. `fuel_prices` and `energy_prices`
-- genuinely did not exist anywhere. This migration closes both gaps:
-- it brings administration to the existing emission factor data, adds a
-- GWP factor reference table, and adds the genuinely-missing fuel/energy
-- price master data.
--
-- Disclosed deviations:
-- 1. GWP factors (`gwp_factors`) are stored per the original blueprint's
--    own explicit requirement ("GWP wajib disimpan di database, bukan di
--    kode") and seeded with the real IPCC AR4/AR5/AR6 constants from
--    this project's own STEP1 blueprint doc. They are an ADMIN-TIME
--    REFERENCE only in this batch -- the admin UI reads them to help an
--    operator fill in a new emission factor's gwp_ch4/gwp_n2o columns --
--    and are NOT live-joined into `emission_v1.ts`'s calculation path.
--    That engine already reads gwp_ch4/gwp_n2o directly off
--    `emission_factors` and is left untouched here, so no existing
--    historical `calculation_results` row's EMISSION_CO2E value changes
--    as a side effect of this migration.
-- 2. `emission_factors` gets 4 new, additive, nullable-or-defaulted
--    columns (`fuel_type_id`, `organization_id`, `is_active`,
--    `deleted_at`) via ALTER TABLE. `fuel_type_code` (the integer the
--    engine actually keys on, matched against the "Fuel Type" measurement
--    parameter an operator enters per batch) is untouched and stays the
--    engine's lookup key -- changing that input-collection design (a free
--    numeric code rather than a dropdown into the real fuel catalogue) is
--    a pre-existing limitation of the measurement-entry flow, out of
--    scope for this batch, and is called out honestly in the delivery
--    report rather than silently left unexplained.
-- 3. The Fuel Catalogue (`fuel_types`) ships with zero seed rows in this
--    checkout (confirmed: no INSERT into fuel_types exists in any prior
--    migration), so the 3 pre-existing demo `emission_factors` rows
--    cannot be linked to a real fuel_type_id -- there is nothing yet to
--    link them to. They keep `fuel_type_id = NULL` (a legitimate "legacy,
--    unlinked" state, not an error) until an admin creates matching fuel
--    types and new, linked emission factor rows.
-- 4. For a newly created emission factor, `fuel_type_code` is assigned
--    automatically by the API (next unused integer) rather than typed by
--    the admin -- the admin picks a real `fuel_type_id` from the
--    catalogue and is told the assigned code so they know what numeric
--    value to enter on a measurement batch's "Fuel Type" parameter.
-- 5. `fuel_prices` mirrors `fuel_properties`' own versioned-by-
--    effective-date design exactly (price is just another dated,
--    sourced attribute of a fuel type) rather than inventing a separate
--    pattern.
-- 6. `energy_prices` (electricity tariff) is organization-scoped only --
--    there is no "electricity type" catalogue to key it to, since this
--    checkout prices exactly one commodity (grid electricity) this way.
-- 7. Decision Effectiveness's `energy_impact` and `emission_impact`
--    (STEP29) are updated in the same commit as this migration:
--    `emission_impact` becomes real, using the already-computed
--    EMISSION_CO2E KPI (exactly the gap this migration closes) averaged
--    before/after, same pattern as the existing `production_impact`;
--    `energy_impact` becomes a real ENERGY QUANTITY delta (GJ, from the
--    already-computed BOILER_FUEL_ENERGY_INPUT KPI), not yet a currency
--    COST delta -- a true cost delta requires resolving which fuel type
--    was actually used in each historical batch and matching it to the
--    fuel price effective on that batch's date, additional complexity
--    deliberately deferred. The fuel_prices/energy_prices data captured
--    by this migration is real and immediately usable for that future
--    enhancement and for other reporting, regardless.
-- 8. All 4 new/extended CRUD surfaces (fuel_prices, energy_prices,
--    emission_factors admin, gwp_factors) reuse the existing
--    fuel.read/fuel.write/fuel.delete permissions rather than inventing
--    new ones -- consistent with the permission-consolidation precedent
--    set in STEP28/29 -- since all of this is fuel/energy/emission
--    reference data an Engineer or Org Admin already manages together.

CREATE TABLE public.fuel_prices (
    id uuid NOT NULL PRIMARY KEY,
    fuel_type_id uuid NOT NULL REFERENCES public.fuel_types(id),
    organization_id uuid REFERENCES public.organizations(id),
    price numeric(18,6) NOT NULL,
    currency character varying(10) NOT NULL,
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
CREATE INDEX idx_fuel_prices_fuel_type_id ON public.fuel_prices (fuel_type_id);

CREATE TABLE public.energy_prices (
    id uuid NOT NULL PRIMARY KEY,
    organization_id uuid REFERENCES public.organizations(id),
    energy_type character varying(30) NOT NULL DEFAULT 'ELECTRICITY',
    price numeric(18,6) NOT NULL,
    currency character varying(10) NOT NULL,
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
    deleted_at timestamp with time zone,
    CONSTRAINT chk_energy_price_type CHECK (energy_type IN ('ELECTRICITY'))
);
CREATE INDEX idx_energy_prices_organization_id ON public.energy_prices (organization_id);

CREATE TABLE public.gwp_factors (
    id uuid NOT NULL PRIMARY KEY,
    gas character varying(20) NOT NULL,
    gwp_version character varying(10) NOT NULL,
    value numeric(10,2) NOT NULL,
    source character varying(255) NOT NULL,
    is_demo boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    created_by uuid,
    updated_by uuid,
    CONSTRAINT chk_gwp_factor_gas CHECK (gas IN ('CO2', 'CH4', 'N2O', 'CH4_FOSSIL', 'CH4_NONFOSSIL')),
    CONSTRAINT chk_gwp_factor_version CHECK (gwp_version IN ('AR4', 'AR5', 'AR6')),
    CONSTRAINT uq_gwp_factor_gas_version UNIQUE (gas, gwp_version)
);

ALTER TABLE public.emission_factors
  ADD COLUMN fuel_type_id uuid REFERENCES public.fuel_types(id),
  ADD COLUMN organization_id uuid REFERENCES public.organizations(id),
  ADD COLUMN is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN deleted_at timestamp with time zone;

CREATE UNIQUE INDEX uq_emission_factor_org_code ON public.emission_factors
  (COALESCE(organization_id, '00000000-0000-0000-0000-000000000000'::uuid), fuel_type_code)
  WHERE deleted_at IS NULL;

-- Real IPCC constants, as tabulated in this project's own
-- claude/MPMP_STEP1_System_Analysis_Blueprint.md section 13.4 --
-- reference data for the admin UI, not live-joined (deviation #1).
INSERT INTO public.gwp_factors (id, gas, gwp_version, value, source, is_demo, created_at, updated_at) VALUES
  ('d4e5f601-0001-4a01-8a01-000000000001', 'CO2', 'AR4', 1, 'IPCC AR4 (2007)', false, now(), now()),
  ('d4e5f601-0001-4a01-8a01-000000000002', 'CO2', 'AR5', 1, 'IPCC AR5 (2013)', false, now(), now()),
  ('d4e5f601-0001-4a01-8a01-000000000003', 'CO2', 'AR6', 1, 'IPCC AR6 (2021)', false, now(), now()),
  ('d4e5f601-0001-4a01-8a01-000000000004', 'CH4_FOSSIL', 'AR4', 25, 'IPCC AR4 (2007)', false, now(), now()),
  ('d4e5f601-0001-4a01-8a01-000000000005', 'CH4_FOSSIL', 'AR5', 30, 'IPCC AR5 (2013)', false, now(), now()),
  ('d4e5f601-0001-4a01-8a01-000000000006', 'CH4_FOSSIL', 'AR6', 29.8, 'IPCC AR6 (2021)', false, now(), now()),
  ('d4e5f601-0001-4a01-8a01-000000000007', 'CH4_NONFOSSIL', 'AR4', 25, 'IPCC AR4 (2007)', false, now(), now()),
  ('d4e5f601-0001-4a01-8a01-000000000008', 'CH4_NONFOSSIL', 'AR5', 28, 'IPCC AR5 (2013)', false, now(), now()),
  ('d4e5f601-0001-4a01-8a01-000000000009', 'CH4_NONFOSSIL', 'AR6', 27.0, 'IPCC AR6 (2021)', false, now(), now()),
  ('d4e5f601-0001-4a01-8a01-00000000000a', 'N2O', 'AR4', 298, 'IPCC AR4 (2007)', false, now(), now()),
  ('d4e5f601-0001-4a01-8a01-00000000000b', 'N2O', 'AR5', 265, 'IPCC AR5 (2013)', false, now(), now()),
  ('d4e5f601-0001-4a01-8a01-00000000000c', 'N2O', 'AR6', 273, 'IPCC AR6 (2021)', false, now(), now());
