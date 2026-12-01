// The Postgres driver underneath @netlify/database (waddler/pg) returns
// `date` columns as Date-like objects, not strings -- unlike `numeric`
// columns, which come back as strings. `instanceof Date` is not reliable
// here (the driver's Date can come from a different bundled realm), so
// this duck-types instead of trusting the prototype chain.
export function toDateStr(value: string | Date | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value.slice(0, 10);
  if (typeof (value as Date).toISOString === "function") return (value as Date).toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

export interface MachineRow {
  id: string;
  organization_id: string;
  site_id: string;
  area_id: string | null;
  machine_type_id: string;
  code: string;
  name: string;
  status: string;
  rated_capacity: string | null;
  rated_capacity_unit: string | null;
  is_demo: boolean;
}

export function machineOut(m: MachineRow) {
  return {
    id: m.id,
    organization_id: m.organization_id,
    site_id: m.site_id,
    area_id: m.area_id,
    machine_type_id: m.machine_type_id,
    code: m.code,
    name: m.name,
    status: m.status,
    rated_capacity: m.rated_capacity !== null ? parseFloat(m.rated_capacity) : null,
    rated_capacity_unit: m.rated_capacity_unit,
    is_demo: m.is_demo,
  };
}

export interface ParamDefRow {
  id: string;
  machine_type_id: string;
  code: string;
  name: string;
  category: string;
  input_method: string;
  is_required: boolean;
  default_unit_id: string | null;
  soft_min: string | null;
  soft_max: string | null;
  hard_min: string | null;
  hard_max: string | null;
}

export function paramDefOut(p: ParamDefRow) {
  return {
    id: p.id,
    machine_type_id: p.machine_type_id,
    code: p.code,
    name: p.name,
    category: p.category,
    input_method: p.input_method,
    is_required: p.is_required,
    default_unit_id: p.default_unit_id,
    soft_min: p.soft_min !== null ? parseFloat(p.soft_min) : null,
    soft_max: p.soft_max !== null ? parseFloat(p.soft_max) : null,
    hard_min: p.hard_min !== null ? parseFloat(p.hard_min) : null,
    hard_max: p.hard_max !== null ? parseFloat(p.hard_max) : null,
  };
}

export interface BatchRow {
  id: string;
  machine_id: string;
  code: string;
  period_date: string | Date;
  status: string;
  is_demo: boolean;
}

export function batchOut(b: BatchRow) {
  return {
    id: b.id,
    machine_id: b.machine_id,
    code: b.code,
    period_date: toDateStr(b.period_date),
    status: b.status,
    is_demo: b.is_demo,
  };
}

export interface MeasurementRow {
  id: string;
  batch_id: string;
  parameter_definition_id: string;
  value_raw: string | null;
  value_normalized: string | null;
  validation_status: string;
  validation_messages: string | null;
}

export function measurementOut(m: MeasurementRow) {
  return {
    id: m.id,
    batch_id: m.batch_id,
    parameter_definition_id: m.parameter_definition_id,
    value_raw: m.value_raw !== null ? parseFloat(m.value_raw) : null,
    value_normalized: m.value_normalized !== null ? parseFloat(m.value_normalized) : null,
    validation_status: m.validation_status,
    validation_messages: m.validation_messages,
  };
}

export interface CalcResultRow {
  id: string;
  batch_id: string;
  machine_id: string;
  kpi_code: string;
  status: string;
  value: string | null;
  unit: string | null;
  message: string | null;
  trace: unknown;
}

export interface UserRow {
  id: string;
  organization_id: string | null;
  email: string;
  full_name: string;
  is_active: boolean;
  last_login_at: string | Date | null;
  created_at: string | Date;
  updated_at: string | Date;
}

export function userOut(u: UserRow, roles: string[]) {
  return {
    id: u.id,
    organization_id: u.organization_id,
    email: u.email,
    full_name: u.full_name,
    is_active: u.is_active,
    roles,
    last_login_at: u.last_login_at ? toDateStr(u.last_login_at as never) ?? u.last_login_at : null,
    created_at: u.created_at,
    updated_at: u.updated_at,
  };
}

export interface OrganizationRow {
  id: string;
  name: string;
  code: string;
  status: string;
  created_at: string | Date;
  updated_at: string | Date;
}

export function organizationOut(o: OrganizationRow) {
  return {
    id: o.id,
    name: o.name,
    code: o.code,
    status: o.status,
    created_at: o.created_at,
    updated_at: o.updated_at,
  };
}

export interface SystemSettingRow {
  id: string;
  organization_id: string | null;
  key: string;
  value: string;
  created_at: string | Date;
  updated_at: string | Date;
}

export function systemSettingOut(s: SystemSettingRow) {
  return {
    id: s.id,
    organization_id: s.organization_id,
    key: s.key,
    value: s.value,
    created_at: s.created_at,
    updated_at: s.updated_at,
  };
}

export interface SiteRow {
  id: string;
  organization_id: string;
  name: string;
  code: string;
  status: string;
  created_at: string | Date;
  updated_at: string | Date;
}

export function siteOut(s: SiteRow) {
  return {
    id: s.id,
    organization_id: s.organization_id,
    name: s.name,
    code: s.code,
    status: s.status,
    created_at: s.created_at,
    updated_at: s.updated_at,
  };
}

export interface AreaRow {
  id: string;
  site_id: string;
  parent_id: string | null;
  name: string;
  code: string;
  path: string | null;
  status: string;
  created_at: string | Date;
  updated_at: string | Date;
}

export function areaOut(a: AreaRow) {
  return {
    id: a.id,
    site_id: a.site_id,
    parent_id: a.parent_id,
    name: a.name,
    code: a.code,
    path: a.path,
    status: a.status,
    created_at: a.created_at,
    updated_at: a.updated_at,
  };
}

export interface FuelTypeRow {
  id: string;
  organization_id: string | null;
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string | Date;
}

export function fuelTypeOut(f: FuelTypeRow) {
  return {
    id: f.id,
    organization_id: f.organization_id,
    code: f.code,
    name: f.name,
    description: f.description,
    is_active: f.is_active,
    created_at: f.created_at,
  };
}

export interface FuelPropertyRow {
  id: string;
  fuel_type_id: string;
  organization_id: string | null;
  property_type: string;
  value: string | number;
  unit: string;
  source: string;
  source_reference: string | null;
  effective_date: string | Date;
  expiry_date: string | Date | null;
  is_active: boolean;
  is_demo: boolean;
}

export function fuelPropertyOut(p: FuelPropertyRow) {
  return {
    id: p.id,
    fuel_type_id: p.fuel_type_id,
    organization_id: p.organization_id,
    property_type: p.property_type,
    value: typeof p.value === "string" ? parseFloat(p.value) : p.value,
    unit: p.unit,
    source: p.source,
    source_reference: p.source_reference,
    effective_date: toDateStr(p.effective_date),
    expiry_date: p.expiry_date ? toDateStr(p.expiry_date) : null,
    is_active: p.is_active,
    is_demo: p.is_demo,
  };
}

export interface SparePartRow {
  id: string;
  organization_id: string;
  part_number: string;
  name: string;
  category: string | null;
  machine_type_id: string | null;
  unit: string;
  min_stock: string | number;
  max_stock: string | number | null;
  current_stock: string | number;
  reorder_point: string | number;
  unit_cost: string | number | null;
  currency: string;
  is_active: boolean;
}

export function sparePartOut(s: SparePartRow) {
  const num = (v: string | number | null) => (v === null ? null : typeof v === "string" ? parseFloat(v) : v);
  return {
    id: s.id,
    organization_id: s.organization_id,
    part_number: s.part_number,
    name: s.name,
    category: s.category,
    machine_type_id: s.machine_type_id,
    unit: s.unit,
    min_stock: num(s.min_stock),
    max_stock: num(s.max_stock),
    current_stock: num(s.current_stock),
    reorder_point: num(s.reorder_point),
    unit_cost: num(s.unit_cost),
    currency: s.currency,
    is_active: s.is_active,
  };
}

export interface TechnicianRow {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  team: string | null;
  department: string | null;
  skill_category: string | null;
  skill_level: string;
  certification: string | null;
  certification_expiry: string | Date | null;
  is_active: boolean;
}

export function technicianOut(t: TechnicianRow) {
  return {
    id: t.id,
    organization_id: t.organization_id,
    code: t.code,
    name: t.name,
    team: t.team,
    department: t.department,
    skill_category: t.skill_category,
    skill_level: t.skill_level,
    certification: t.certification,
    certification_expiry: t.certification_expiry ? toDateStr(t.certification_expiry) : null,
    is_active: t.is_active,
  };
}

export function calcResultOut(r: CalcResultRow) {
  return {
    id: r.id,
    batch_id: r.batch_id,
    machine_id: r.machine_id,
    kpi_code: r.kpi_code,
    status: r.status,
    value: r.value !== null ? parseFloat(r.value) : null,
    unit: r.unit,
    message: r.message,
    trace: r.trace,
  };
}
