// Plain Postgres wire behavior (true under both the original
// @netlify/database driver and the postgres.js driver that replaced it --
// this was never Netlify-specific) returns `date` columns as Date-like
// objects, not strings -- unlike `numeric` columns, which come back as
// strings. `instanceof Date` is not reliable here (the driver's Date can
// come from a different bundled realm), so this duck-types instead of
// trusting the prototype chain.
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

export interface AlertRuleRow {
  id: string;
  code: string;
  name: string;
  kpi_code: string;
  direction: string;
  warning_threshold: string | null;
  critical_threshold: string | null;
  is_active: boolean;
  is_demo: boolean;
  created_at: string | Date;
  updated_at: string | Date;
}

export function alertRuleOut(r: AlertRuleRow) {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    kpi_code: r.kpi_code,
    direction: r.direction,
    warning_threshold: r.warning_threshold !== null ? parseFloat(r.warning_threshold) : null,
    critical_threshold: r.critical_threshold !== null ? parseFloat(r.critical_threshold) : null,
    is_active: r.is_active,
    is_demo: r.is_demo,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

export interface ConditionRuleRow {
  id: string;
  code: string;
  name: string;
  machine_type_id: string;
  target_code: string;
  rule_type: string;
  warning_threshold: string | null;
  critical_threshold: string | null;
  resulting_status: string;
  alert_severity: string;
  is_enabled: boolean;
  is_demo: boolean;
  created_at: string | Date;
  updated_at: string | Date;
}

export function conditionRuleOut(r: ConditionRuleRow) {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    machine_type_id: r.machine_type_id,
    target_code: r.target_code,
    rule_type: r.rule_type,
    warning_threshold: r.warning_threshold !== null ? parseFloat(r.warning_threshold) : null,
    critical_threshold: r.critical_threshold !== null ? parseFloat(r.critical_threshold) : null,
    resulting_status: r.resulting_status,
    alert_severity: r.alert_severity,
    is_enabled: r.is_enabled,
    is_demo: r.is_demo,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

export interface FailureCodeRow {
  id: string;
  code: string;
  category: string;
  description: string | null;
  is_active: boolean;
  created_at: string | Date;
}

export function failureCodeOut(f: FailureCodeRow) {
  return {
    id: f.id,
    code: f.code,
    category: f.category,
    description: f.description,
    is_active: f.is_active,
    created_at: f.created_at,
  };
}

export interface FailureEventRow {
  id: string;
  machine_id: string;
  failure_code_id: string;
  detected_at: string | Date;
  classified_by: string | null;
  classified_at: string | Date;
  severity: string;
  description: string | null;
  work_order_id: string | null;
  is_demo: boolean;
  created_at: string | Date;
}

export function failureEventOut(e: FailureEventRow) {
  return {
    id: e.id,
    machine_id: e.machine_id,
    failure_code_id: e.failure_code_id,
    detected_at: e.detected_at,
    classified_by: e.classified_by,
    classified_at: e.classified_at,
    severity: e.severity,
    description: e.description,
    work_order_id: e.work_order_id,
    is_demo: e.is_demo,
    created_at: e.created_at,
  };
}

export interface MaintenanceRecommendationRow {
  id: string;
  machine_id: string;
  organization_id: string;
  condition_rule_id: string | null;
  recommended_action: string;
  urgency: string;
  status: string;
  reviewed_by: string | null;
  reviewed_at: string | Date | null;
  approved_by: string | null;
  approved_at: string | Date | null;
  rejection_reason: string | null;
  maintenance_request_id: string | null;
  is_demo: boolean;
  created_at: string | Date;
}

export function maintenanceRecommendationOut(r: MaintenanceRecommendationRow) {
  return {
    id: r.id,
    machine_id: r.machine_id,
    organization_id: r.organization_id,
    condition_rule_id: r.condition_rule_id,
    recommended_action: r.recommended_action,
    urgency: r.urgency,
    status: r.status,
    reviewed_by: r.reviewed_by,
    reviewed_at: r.reviewed_at,
    approved_by: r.approved_by,
    approved_at: r.approved_at,
    rejection_reason: r.rejection_reason,
    maintenance_request_id: r.maintenance_request_id,
    is_demo: r.is_demo,
    created_at: r.created_at,
  };
}

export interface ManualOverrideRow {
  id: string;
  machine_id: string;
  parameter_id: string;
  original_value: string | null;
  override_value: string;
  reason: string;
  requested_by: string | null;
  approved_by: string | null;
  status: string;
  expires_at: string | Date | null;
  created_at: string | Date;
}

export function manualOverrideOut(o: ManualOverrideRow) {
  return {
    id: o.id,
    machine_id: o.machine_id,
    parameter_id: o.parameter_id,
    original_value: o.original_value !== null ? parseFloat(o.original_value) : null,
    override_value: parseFloat(o.override_value),
    reason: o.reason,
    requested_by: o.requested_by,
    approved_by: o.approved_by,
    status: o.status,
    expires_at: o.expires_at,
    created_at: o.created_at,
  };
}

export interface AssetRow {
  id: string;
  organization_id: string;
  site_id: string | null;
  area_id: string | null;
  parent_asset_id: string | null;
  machine_id: string | null;
  asset_code: string;
  asset_name: string;
  asset_type: string;
  asset_category: string | null;
  manufacturer: string | null;
  model: string | null;
  serial_number: string | null;
  year_manufactured: number | null;
  installation_date: string | Date | null;
  commissioning_date: string | Date | null;
  location: string | null;
  status: string;
  criticality: string | null;
  description: string | null;
  is_demo: boolean;
  created_at: string | Date;
  updated_at: string | Date;
}

export function assetOut(a: AssetRow) {
  return {
    id: a.id,
    organization_id: a.organization_id,
    site_id: a.site_id,
    area_id: a.area_id,
    parent_asset_id: a.parent_asset_id,
    machine_id: a.machine_id,
    asset_code: a.asset_code,
    asset_name: a.asset_name,
    asset_type: a.asset_type,
    asset_category: a.asset_category,
    manufacturer: a.manufacturer,
    model: a.model,
    serial_number: a.serial_number,
    year_manufactured: a.year_manufactured,
    installation_date: a.installation_date ? toDateStr(a.installation_date) : null,
    commissioning_date: a.commissioning_date ? toDateStr(a.commissioning_date) : null,
    location: a.location,
    status: a.status,
    criticality: a.criticality,
    description: a.description,
    is_demo: a.is_demo,
    created_at: a.created_at,
    updated_at: a.updated_at,
  };
}

export interface AssetSpecificationRow {
  id: string;
  asset_id: string;
  specification_code: string;
  specification_name: string;
  value: string;
  unit: string | null;
  source: string | null;
  effective_date: string | Date;
  is_demo: boolean;
  created_at: string | Date;
}

export function assetSpecificationOut(s: AssetSpecificationRow) {
  return {
    id: s.id,
    asset_id: s.asset_id,
    specification_code: s.specification_code,
    specification_name: s.specification_name,
    value: s.value,
    unit: s.unit,
    source: s.source,
    effective_date: toDateStr(s.effective_date),
    is_demo: s.is_demo,
    created_at: s.created_at,
  };
}

export interface AssetDocumentRow {
  id: string;
  asset_id: string;
  document_type: string;
  title: string;
  description: string | null;
  reference_url: string | null;
  effective_date: string | Date | null;
  expiry_date: string | Date | null;
  is_demo: boolean;
  created_at: string | Date;
}

export function assetDocumentOut(d: AssetDocumentRow) {
  return {
    id: d.id,
    asset_id: d.asset_id,
    document_type: d.document_type,
    title: d.title,
    description: d.description,
    reference_url: d.reference_url,
    effective_date: d.effective_date ? toDateStr(d.effective_date) : null,
    expiry_date: d.expiry_date ? toDateStr(d.expiry_date) : null,
    is_demo: d.is_demo,
    created_at: d.created_at,
  };
}

export interface AssetWarrantyRow {
  id: string;
  asset_id: string;
  provider: string;
  warranty_type: string;
  start_date: string | Date;
  end_date: string | Date;
  coverage: string | null;
  terms: string | null;
  is_demo: boolean;
  created_at: string | Date;
}

// Status is computed on read (ACTIVE/EXPIRING/EXPIRED/UNKNOWN) from
// start_date/end_date, rather than written by a scheduled job -- see the
// migration's deviation notes. Shared with service_contracts (batch 10),
// which needs the exact same ACTIVE/EXPIRING/EXPIRED/UNKNOWN discipline.
export function dateRangeStatus(start: string | null, end: string | null): string {
  const today = new Date().toISOString().slice(0, 10);
  if (!start || !end) return "UNKNOWN";
  if (end < today) return "EXPIRED";
  const daysLeft = (new Date(end).getTime() - new Date(today).getTime()) / 86400000;
  if (daysLeft <= 30) return "EXPIRING";
  if (start <= today) return "ACTIVE";
  return "UNKNOWN";
}

export function assetWarrantyOut(w: AssetWarrantyRow) {
  const start = toDateStr(w.start_date);
  const end = toDateStr(w.end_date);
  return {
    id: w.id,
    asset_id: w.asset_id,
    provider: w.provider,
    warranty_type: w.warranty_type,
    start_date: start,
    end_date: end,
    coverage: w.coverage,
    terms: w.terms,
    status: dateRangeStatus(start, end),
    is_demo: w.is_demo,
    created_at: w.created_at,
  };
}

export interface AssetCostRow {
  id: string;
  asset_id: string;
  cost_type: string;
  description: string | null;
  amount: string;
  currency: string;
  incurred_at: string | Date;
  related_work_order_id: string | null;
  is_demo: boolean;
}

export function assetCostOut(c: AssetCostRow) {
  return {
    id: c.id,
    asset_id: c.asset_id,
    cost_type: c.cost_type,
    description: c.description,
    amount: parseFloat(c.amount),
    currency: c.currency,
    incurred_at: c.incurred_at,
    related_work_order_id: c.related_work_order_id,
    is_demo: c.is_demo,
  };
}

// Matches the audit_logs table already shipped in the base init schema
// (20261201060000) -- actor_id/organization_id/old_values/new_values/
// created_at, not the actor_user_id/old_value/new_value/timestamp shape
// this batch originally (and wrongly) assumed before its first deploy
// failed with "relation audit_logs already exists".
export interface AuditLogRow {
  id: string;
  actor_id: string | null;
  organization_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  old_values: unknown;
  new_values: unknown;
  reason: string | null;
  created_at: string | Date;
  updated_at: string | Date;
  created_by: string | null;
  updated_by: string | null;
}

export function auditLogOut(a: AuditLogRow) {
  return {
    id: a.id,
    actor_id: a.actor_id,
    organization_id: a.organization_id,
    action: a.action,
    entity_type: a.entity_type,
    entity_id: a.entity_id,
    old_values: a.old_values,
    new_values: a.new_values,
    reason: a.reason,
    // "timestamp" is the field name the frontend reads; it's just
    // created_at under a friendlier name (this table has no separate
    // "timestamp" column of its own).
    timestamp: a.created_at,
  };
}

export interface DataSourceRow {
  id: string;
  organization_id: string;
  site_id: string | null;
  area_id: string | null;
  machine_id: string | null;
  source_code: string;
  source_name: string;
  source_type: string;
  description: string | null;
  status: string;
  is_demo: boolean;
  created_at: string | Date;
  updated_at: string | Date;
}

export function dataSourceOut(d: DataSourceRow) {
  return {
    id: d.id,
    organization_id: d.organization_id,
    site_id: d.site_id,
    area_id: d.area_id,
    machine_id: d.machine_id,
    source_code: d.source_code,
    source_name: d.source_name,
    source_type: d.source_type,
    description: d.description,
    status: d.status,
    is_demo: d.is_demo,
    created_at: d.created_at,
    updated_at: d.updated_at,
  };
}

export interface DataTagRow {
  id: string;
  data_source_id: string;
  tag_code: string;
  tag_name: string;
  machine_id: string | null;
  parameter_id: string | null;
  external_tag: string | null;
  description: string | null;
  data_type: string;
  unit: string | null;
  raw_unit: string | null;
  scale_factor: string;
  offset: string;
  status: string;
  is_demo: boolean;
  created_at: string | Date;
}

export function dataTagOut(t: DataTagRow) {
  return {
    id: t.id,
    data_source_id: t.data_source_id,
    tag_code: t.tag_code,
    tag_name: t.tag_name,
    machine_id: t.machine_id,
    parameter_id: t.parameter_id,
    external_tag: t.external_tag,
    description: t.description,
    data_type: t.data_type,
    unit: t.unit,
    raw_unit: t.raw_unit,
    scale_factor: parseFloat(t.scale_factor),
    offset: parseFloat(t.offset),
    status: t.status,
    is_demo: t.is_demo,
    created_at: t.created_at,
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

export interface DiagnosticRuleRow {
  id: string;
  code: string;
  name: string;
  machine_type_id: string;
  description: string | null;
  conditions: unknown;
  potential_causes: string;
  recommended_inspections: string;
  base_confidence: string;
  severity_points: string;
  support_points_per_condition: string;
  persistence_points_per_hour: string;
  recurrence_points: string;
  is_enabled: boolean;
  is_demo: boolean;
}

export function diagnosticRuleOut(r: DiagnosticRuleRow) {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    machine_type_id: r.machine_type_id,
    description: r.description,
    conditions: r.conditions,
    potential_causes: r.potential_causes,
    recommended_inspections: r.recommended_inspections,
    base_confidence: parseFloat(r.base_confidence),
    severity_points: parseFloat(r.severity_points),
    support_points_per_condition: parseFloat(r.support_points_per_condition),
    persistence_points_per_hour: parseFloat(r.persistence_points_per_hour),
    recurrence_points: parseFloat(r.recurrence_points),
    is_enabled: r.is_enabled,
    is_demo: r.is_demo,
  };
}

export interface DiagnosticResultRow {
  id: string;
  diagnostic_rule_id: string;
  machine_id: string;
  organization_id: string;
  matched_alert_ids: unknown;
  matched_conditions: unknown;
  score: string;
  score_band: string;
  confidence: string;
  is_recurrent: boolean;
  occurrence_count_30d: number;
  status: string;
  first_raised_at: string | Date;
  last_evaluated_at: string | Date;
  resolved_at: string | Date | null;
  is_demo: boolean;
}

export function diagnosticResultOut(r: DiagnosticResultRow) {
  return {
    id: r.id,
    diagnostic_rule_id: r.diagnostic_rule_id,
    machine_id: r.machine_id,
    organization_id: r.organization_id,
    matched_alert_ids: r.matched_alert_ids,
    matched_conditions: r.matched_conditions,
    score: parseFloat(r.score),
    score_band: r.score_band,
    confidence: parseFloat(r.confidence),
    is_recurrent: r.is_recurrent,
    occurrence_count_30d: r.occurrence_count_30d,
    status: r.status,
    first_raised_at: r.first_raised_at,
    last_evaluated_at: r.last_evaluated_at,
    resolved_at: r.resolved_at,
    is_demo: r.is_demo,
  };
}

export interface DiagnosticActionRow {
  id: string;
  diagnostic_result_id: string;
  description: string;
  assigned_to: string | null;
  due_date: string | Date | null;
  status: string;
  completed_at: string | Date | null;
}

export function diagnosticActionOut(a: DiagnosticActionRow) {
  return {
    id: a.id,
    diagnostic_result_id: a.diagnostic_result_id,
    description: a.description,
    assigned_to: a.assigned_to,
    due_date: toDateStr(a.due_date),
    status: a.status,
    completed_at: a.completed_at,
  };
}

export interface MachineEventRow {
  id: string;
  machine_id: string;
  organization_id: string;
  event_type: string;
  occurred_at: string | Date;
  title: string;
  description: string | null;
  data: unknown;
  alert_id: string | null;
  diagnostic_result_id: string | null;
  is_demo: boolean;
}

export function machineEventOut(e: MachineEventRow) {
  return {
    id: e.id,
    machine_id: e.machine_id,
    organization_id: e.organization_id,
    event_type: e.event_type,
    occurred_at: e.occurred_at,
    title: e.title,
    description: e.description,
    data: e.data,
    alert_id: e.alert_id,
    diagnostic_result_id: e.diagnostic_result_id,
    is_demo: e.is_demo,
  };
}

export interface AlertInvestigationRow {
  id: string;
  alert_id: string;
  note: string;
  status: string;
  created_at: string | Date;
  updated_at: string | Date;
  created_by: string | null;
}

export function alertInvestigationOut(i: AlertInvestigationRow) {
  return {
    id: i.id,
    alert_id: i.alert_id,
    note: i.note,
    status: i.status,
    created_at: i.created_at,
    updated_at: i.updated_at,
    created_by: i.created_by,
  };
}

export interface AlertNotificationRuleRow {
  id: string;
  name: string;
  organization_id: string;
  machine_id: string | null;
  minimum_severity: string;
  channel: string;
  recipients: unknown;
  escalation_delay_minutes: number | null;
  is_enabled: boolean;
}

export function alertNotificationRuleOut(n: AlertNotificationRuleRow) {
  return {
    id: n.id,
    name: n.name,
    organization_id: n.organization_id,
    machine_id: n.machine_id,
    minimum_severity: n.minimum_severity,
    channel: n.channel,
    recipients: n.recipients,
    escalation_delay_minutes: n.escalation_delay_minutes,
    is_enabled: n.is_enabled,
  };
}

export interface AlertSuppressionRow {
  id: string;
  organization_id: string;
  scope: string;
  machine_id: string | null;
  reason: string;
  notes: string | null;
  starts_at: string | Date;
  ends_at: string | Date | null;
  ended_early_at: string | Date | null;
  is_demo: boolean;
}

export function alertSuppressionOut(s: AlertSuppressionRow) {
  const now = new Date();
  const ended = s.ended_early_at !== null || (s.ends_at !== null && new Date(s.ends_at) < now);
  return {
    id: s.id,
    organization_id: s.organization_id,
    scope: s.scope,
    machine_id: s.machine_id,
    reason: s.reason,
    notes: s.notes,
    starts_at: s.starts_at,
    ends_at: s.ends_at,
    ended_early_at: s.ended_early_at,
    is_active: !ended,
    is_demo: s.is_demo,
  };
}

export interface ReportDefinitionRow {
  id: string;
  report_code: string;
  report_name: string;
  description: string | null;
  report_type: string;
  scope_type: string;
  default_period: string;
  default_format: string;
  is_enabled: boolean;
  organization_id: string | null;
  is_demo: boolean;
}

export function reportDefinitionOut(r: ReportDefinitionRow) {
  return {
    id: r.id,
    report_code: r.report_code,
    report_name: r.report_name,
    description: r.description,
    report_type: r.report_type,
    scope_type: r.scope_type,
    default_period: r.default_period,
    default_format: r.default_format,
    is_enabled: r.is_enabled,
    organization_id: r.organization_id,
    is_demo: r.is_demo,
  };
}

export interface ReportArchiveRow {
  id: string;
  report_definition_id: string | null;
  report_type: string;
  scope_type: string;
  organization_id: string | null;
  machine_id: string | null;
  period_preset: string;
  period_start: string | Date;
  period_end: string | Date;
  content: unknown;
  status: string;
  error_message: string | null;
  report_version: number;
  superseded_by_id: string | null;
  regenerated_from_id: string | null;
  is_demo: boolean;
  generated_at: string | Date;
  generated_by: string | null;
}

/** `includeContent` is false for list views (the dataset can be large) and true for the single-archive detail GET. */
export function reportArchiveOut(a: ReportArchiveRow, includeContent = true) {
  return {
    id: a.id,
    report_definition_id: a.report_definition_id,
    report_type: a.report_type,
    scope_type: a.scope_type,
    organization_id: a.organization_id,
    machine_id: a.machine_id,
    period_preset: a.period_preset,
    period_start: toDateStr(a.period_start),
    period_end: toDateStr(a.period_end),
    content: includeContent ? a.content : undefined,
    status: a.status,
    error_message: a.error_message,
    report_version: a.report_version,
    superseded_by_id: a.superseded_by_id,
    regenerated_from_id: a.regenerated_from_id,
    is_demo: a.is_demo,
    generated_at: a.generated_at,
    generated_by: a.generated_by,
  };
}

export interface ReportScheduleRow {
  id: string;
  report_definition_id: string;
  name: string;
  frequency: string;
  period_preset: string;
  format: string;
  recipients: unknown;
  scope_type: string;
  machine_id: string | null;
  organization_id: string | null;
  status: string;
  next_run: string | Date | null;
  last_run: string | Date | null;
  is_demo: boolean;
}

export function reportScheduleOut(s: ReportScheduleRow) {
  return {
    id: s.id,
    report_definition_id: s.report_definition_id,
    name: s.name,
    frequency: s.frequency,
    period_preset: s.period_preset,
    format: s.format,
    recipients: s.recipients,
    scope_type: s.scope_type,
    machine_id: s.machine_id,
    organization_id: s.organization_id,
    status: s.status,
    next_run: s.next_run,
    last_run: s.last_run,
    is_demo: s.is_demo,
  };
}

export interface AnalyticsResultRow {
  id: string;
  machine_id: string;
  organization_id: string;
  result_type: string;
  kpi_code: string;
  period_start: string | Date;
  period_end: string | Date;
  data_sufficiency: string;
  payload: unknown;
  source_reference: unknown;
  analytics_method_version: string;
  is_demo: boolean;
  computed_at: string | Date;
  computed_by: string | null;
}

export function analyticsResultOut(r: AnalyticsResultRow) {
  return {
    id: r.id,
    machine_id: r.machine_id,
    organization_id: r.organization_id,
    result_type: r.result_type,
    kpi_code: r.kpi_code,
    period_start: toDateStr(r.period_start),
    period_end: toDateStr(r.period_end),
    data_sufficiency: r.data_sufficiency,
    payload: r.payload,
    source_reference: r.source_reference,
    analytics_method_version: r.analytics_method_version,
    is_demo: r.is_demo,
    computed_at: r.computed_at,
    computed_by: r.computed_by,
  };
}

export interface AnalyticsOpportunityRuleRow {
  id: string;
  organization_id: string | null;
  rule_code: string;
  rule_name: string;
  description: string | null;
  kpi_code: string;
  direction: string;
  threshold_value: string;
  min_effect_pct: string;
  status: string;
  version: number;
  previous_version_id: string | null;
  superseded_by_id: string | null;
  is_demo: boolean;
  created_at: string | Date;
  updated_at: string | Date;
}

export function analyticsOpportunityRuleOut(r: AnalyticsOpportunityRuleRow) {
  return {
    id: r.id,
    organization_id: r.organization_id,
    rule_code: r.rule_code,
    rule_name: r.rule_name,
    description: r.description,
    kpi_code: r.kpi_code,
    direction: r.direction,
    threshold_value: Number(r.threshold_value),
    min_effect_pct: Number(r.min_effect_pct),
    status: r.status,
    version: r.version,
    previous_version_id: r.previous_version_id,
    superseded_by_id: r.superseded_by_id,
    is_demo: r.is_demo,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

export interface AnalyticsOpportunityRow {
  id: string;
  machine_id: string;
  organization_id: string;
  opportunity_rule_id: string;
  kpi_code: string;
  confidence: string;
  status: string;
  details: unknown;
  detected_at: string | Date;
  dismissed_at: string | Date | null;
  dismissed_by: string | null;
  dismiss_reason: string | null;
  is_demo: boolean;
}

export function analyticsOpportunityOut(o: AnalyticsOpportunityRow) {
  return {
    id: o.id,
    machine_id: o.machine_id,
    organization_id: o.organization_id,
    opportunity_rule_id: o.opportunity_rule_id,
    kpi_code: o.kpi_code,
    confidence: o.confidence,
    status: o.status,
    details: o.details,
    detected_at: o.detected_at,
    dismissed_at: o.dismissed_at,
    dismissed_by: o.dismissed_by,
    dismiss_reason: o.dismiss_reason,
    is_demo: o.is_demo,
  };
}

export interface AnalyticsSavingsRecordRow {
  id: string;
  machine_id: string;
  organization_id: string;
  opportunity_id: string | null;
  kpi_code: string;
  tier: string;
  estimated_value: string;
  unit: string;
  period_start: string | Date;
  period_end: string | Date;
  evidence: string | null;
  verified_at: string | Date | null;
  verified_by: string | null;
  is_demo: boolean;
  created_at: string | Date;
}

export function analyticsSavingsRecordOut(s: AnalyticsSavingsRecordRow) {
  return {
    id: s.id,
    machine_id: s.machine_id,
    organization_id: s.organization_id,
    opportunity_id: s.opportunity_id,
    kpi_code: s.kpi_code,
    tier: s.tier,
    estimated_value: Number(s.estimated_value),
    unit: s.unit,
    period_start: toDateStr(s.period_start),
    period_end: toDateStr(s.period_end),
    evidence: s.evidence,
    verified_at: s.verified_at,
    verified_by: s.verified_by,
    is_demo: s.is_demo,
    created_at: s.created_at,
  };
}

export interface AnalyticsOptimizationRecommendationRow {
  id: string;
  machine_id: string;
  organization_id: string;
  opportunity_id: string | null;
  title: string;
  description: string;
  estimated_impact: unknown;
  status: string;
  review_reason: string | null;
  reviewed_at: string | Date | null;
  reviewed_by: string | null;
  is_demo: boolean;
  created_at: string | Date;
}

export function analyticsOptimizationRecommendationOut(r: AnalyticsOptimizationRecommendationRow) {
  return {
    id: r.id,
    machine_id: r.machine_id,
    organization_id: r.organization_id,
    opportunity_id: r.opportunity_id,
    title: r.title,
    description: r.description,
    estimated_impact: r.estimated_impact,
    status: r.status,
    review_reason: r.review_reason,
    reviewed_at: r.reviewed_at,
    reviewed_by: r.reviewed_by,
    is_demo: r.is_demo,
    created_at: r.created_at,
  };
}

export interface AnalyticsScenarioRow {
  id: string;
  machine_id: string;
  organization_id: string;
  kpi_code: string;
  baseline_batch_id: string | null;
  overrides: unknown;
  result_status: string;
  result_value: string | null;
  trace: unknown;
  is_demo: boolean;
  created_at: string | Date;
}

export function analyticsScenarioOut(s: AnalyticsScenarioRow) {
  return {
    id: s.id,
    machine_id: s.machine_id,
    organization_id: s.organization_id,
    kpi_code: s.kpi_code,
    baseline_batch_id: s.baseline_batch_id,
    overrides: s.overrides,
    result_status: s.result_status,
    result_value: s.result_value !== null ? Number(s.result_value) : null,
    trace: s.trace,
    is_demo: s.is_demo,
    created_at: s.created_at,
  };
}

export interface PerformanceTargetRow {
  id: string;
  organization_id: string;
  scope_type: string;
  machine_id: string | null;
  site_id: string | null;
  machine_type_id: string | null;
  definition_code: string;
  target_value: string;
  unit_label: string | null;
  direction: string;
  excellent_deviation_pct: string;
  warning_deviation_pct: string;
  critical_deviation_pct: string;
  effective_from: string;
  source: string | null;
  is_demo: boolean;
  created_at: string | Date;
  updated_at: string | Date;
  created_by: string | null;
  updated_by: string | null;
  deleted_at: string | Date | null;
}

export function performanceTargetOut(t: PerformanceTargetRow) {
  return {
    id: t.id,
    organization_id: t.organization_id,
    scope_type: t.scope_type,
    machine_id: t.machine_id,
    site_id: t.site_id,
    machine_type_id: t.machine_type_id,
    definition_code: t.definition_code,
    target_value: Number(t.target_value),
    unit_label: t.unit_label,
    direction: t.direction,
    excellent_deviation_pct: Number(t.excellent_deviation_pct),
    warning_deviation_pct: Number(t.warning_deviation_pct),
    critical_deviation_pct: Number(t.critical_deviation_pct),
    effective_from: toDateStr(t.effective_from),
    source: t.source,
    is_demo: t.is_demo,
    created_at: t.created_at,
    updated_at: t.updated_at,
  };
}

export interface PerformanceBaselineRow {
  id: string;
  machine_id: string;
  organization_id: string;
  definition_code: string;
  baseline_value: string;
  unit_label: string | null;
  period_start: string;
  period_end: string;
  method: string;
  sample_count: number;
  is_demo: boolean;
  created_at: string | Date;
  created_by: string | null;
}

export function performanceBaselineOut(b: PerformanceBaselineRow) {
  return {
    id: b.id,
    machine_id: b.machine_id,
    organization_id: b.organization_id,
    definition_code: b.definition_code,
    baseline_value: Number(b.baseline_value),
    unit_label: b.unit_label,
    period_start: toDateStr(b.period_start),
    period_end: toDateStr(b.period_end),
    method: b.method,
    sample_count: b.sample_count,
    is_demo: b.is_demo,
    created_at: b.created_at,
  };
}

// --- Asset Management extensions (batch 10) ---

export interface AssetRelationshipRow {
  id: string;
  asset_id: string;
  related_asset_id: string;
  relationship_type: string;
  status: string;
  notes: string | null;
  effective_from: string | Date;
  ended_at: string | Date | null;
  is_demo: boolean;
  created_at: string | Date;
}

export function assetRelationshipOut(r: AssetRelationshipRow) {
  return {
    id: r.id,
    asset_id: r.asset_id,
    related_asset_id: r.related_asset_id,
    relationship_type: r.relationship_type,
    status: r.status,
    notes: r.notes,
    effective_from: toDateStr(r.effective_from),
    ended_at: r.ended_at,
    is_demo: r.is_demo,
    created_at: r.created_at,
  };
}

export interface AssetCriticalityAssessmentRow {
  id: string;
  asset_id: string;
  criticality_level: string;
  score: string | null;
  criteria: string;
  assessed_by: string | null;
  assessed_at: string | Date;
  is_demo: boolean;
  created_at: string | Date;
}

export function assetCriticalityAssessmentOut(c: AssetCriticalityAssessmentRow) {
  return {
    id: c.id,
    asset_id: c.asset_id,
    criticality_level: c.criticality_level,
    score: c.score !== null ? Number(c.score) : null,
    criteria: c.criteria,
    assessed_by: c.assessed_by,
    assessed_at: c.assessed_at,
    is_demo: c.is_demo,
    created_at: c.created_at,
  };
}

export interface AssetIdentifierRow {
  id: string;
  asset_id: string;
  identifier_type: string;
  value: string;
  is_primary: boolean;
  is_demo: boolean;
  created_at: string | Date;
}

export function assetIdentifierOut(i: AssetIdentifierRow) {
  return {
    id: i.id,
    asset_id: i.asset_id,
    identifier_type: i.identifier_type,
    value: i.value,
    is_primary: i.is_primary,
    is_demo: i.is_demo,
    created_at: i.created_at,
  };
}

export interface ServiceContractRow {
  id: string;
  asset_id: string;
  provider: string;
  contract_type: string;
  start_date: string | Date;
  end_date: string | Date;
  coverage: string | null;
  cost: string | null;
  currency: string;
  is_demo: boolean;
  created_at: string | Date;
}

export function serviceContractOut(s: ServiceContractRow) {
  const start = toDateStr(s.start_date);
  const end = toDateStr(s.end_date);
  return {
    id: s.id,
    asset_id: s.asset_id,
    provider: s.provider,
    contract_type: s.contract_type,
    start_date: start,
    end_date: end,
    coverage: s.coverage,
    cost: s.cost !== null ? Number(s.cost) : null,
    currency: s.currency,
    status: dateRangeStatus(start, end),
    is_demo: s.is_demo,
    created_at: s.created_at,
  };
}

export interface CalibrationRecordRow {
  id: string;
  asset_id: string;
  calibrated_by: string | null;
  calibration_date: string | Date;
  next_due_date: string | Date | null;
  result_status: string;
  standard_used: string | null;
  certificate_reference: string | null;
  notes: string | null;
  is_demo: boolean;
  created_at: string | Date;
}

export function calibrationRecordOut(c: CalibrationRecordRow) {
  return {
    id: c.id,
    asset_id: c.asset_id,
    calibrated_by: c.calibrated_by,
    calibration_date: toDateStr(c.calibration_date),
    next_due_date: c.next_due_date ? toDateStr(c.next_due_date) : null,
    result_status: c.result_status,
    standard_used: c.standard_used,
    certificate_reference: c.certificate_reference,
    notes: c.notes,
    is_demo: c.is_demo,
    created_at: c.created_at,
  };
}

export interface AssetSparePartRow {
  id: string;
  asset_id: string;
  spare_part_id: string;
  quantity_required: string;
  notes: string | null;
  is_demo: boolean;
  created_at: string | Date;
}

export function assetSparePartOut(s: AssetSparePartRow) {
  return {
    id: s.id,
    asset_id: s.asset_id,
    spare_part_id: s.spare_part_id,
    quantity_required: Number(s.quantity_required),
    notes: s.notes,
    is_demo: s.is_demo,
    created_at: s.created_at,
  };
}

export interface AssetLifecycleEventRow {
  id: string;
  asset_id: string;
  event_type: string;
  event_date: string | Date;
  description: string | null;
  performed_by: string | null;
  related_work_order_id: string | null;
  is_demo: boolean;
  created_at: string | Date;
}

export function assetLifecycleEventOut(e: AssetLifecycleEventRow) {
  return {
    id: e.id,
    asset_id: e.asset_id,
    event_type: e.event_type,
    event_date: toDateStr(e.event_date),
    description: e.description,
    performed_by: e.performed_by,
    related_work_order_id: e.related_work_order_id,
    is_demo: e.is_demo,
    created_at: e.created_at,
  };
}

// --- Historian & Data Quality (batch 11) ---

export interface HistorianMeasurementRow {
  id: string;
  organization_id: string;
  machine_id: string;
  parameter_definition_id: string;
  data_tag_id: string | null;
  source_type: string;
  source_measurement_id: string | null;
  recorded_at: string | Date;
  raw_value: string | number | null;
  raw_unit_id: string | null;
  quality_status: string;
  validation_checks: unknown;
  checked_at: string | Date | null;
  is_demo: boolean;
  created_at: string | Date;
  updated_at: string | Date;
}

export function historianMeasurementOut(h: HistorianMeasurementRow) {
  return {
    id: h.id,
    organization_id: h.organization_id,
    machine_id: h.machine_id,
    parameter_definition_id: h.parameter_definition_id,
    data_tag_id: h.data_tag_id,
    source_type: h.source_type,
    source_measurement_id: h.source_measurement_id,
    recorded_at: h.recorded_at,
    raw_value: h.raw_value === null ? null : Number(h.raw_value),
    raw_unit_id: h.raw_unit_id,
    quality_status: h.quality_status,
    validation_checks: h.validation_checks,
    checked_at: h.checked_at,
    is_demo: h.is_demo,
    created_at: h.created_at,
  };
}

export interface DataQualityRuleRow {
  id: string;
  organization_id: string | null;
  machine_type_id: string | null;
  parameter_definition_id: string | null;
  check_type: string;
  threshold_value: string | number | null;
  is_active: boolean;
  is_demo: boolean;
  created_at: string | Date;
  updated_at: string | Date;
}

export function dataQualityRuleOut(r: DataQualityRuleRow) {
  return {
    id: r.id,
    organization_id: r.organization_id,
    machine_type_id: r.machine_type_id,
    parameter_definition_id: r.parameter_definition_id,
    check_type: r.check_type,
    threshold_value: r.threshold_value === null ? null : Number(r.threshold_value),
    is_active: r.is_active,
    is_demo: r.is_demo,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

export interface DataQualityScoreRow {
  id: string;
  machine_id: string;
  period_start: string | Date;
  period_end: string | Date;
  overall_score: string | number | null;
  dimension_scores: unknown;
  status: string;
  is_latest: boolean;
  is_demo: boolean;
  created_at: string | Date;
}

export function dataQualityScoreOut(s: DataQualityScoreRow) {
  return {
    id: s.id,
    machine_id: s.machine_id,
    period_start: s.period_start,
    period_end: s.period_end,
    overall_score: s.overall_score === null ? null : Number(s.overall_score),
    dimension_scores: s.dimension_scores,
    status: s.status,
    is_latest: s.is_latest,
    is_demo: s.is_demo,
    created_at: s.created_at,
  };
}

export interface HistorianAggregateRow {
  id: string;
  machine_id: string;
  parameter_definition_id: string;
  bucket_start: string | Date;
  bucket_size: string;
  method: string;
  value: string | number;
  sample_count: number;
  is_demo: boolean;
  created_at: string | Date;
  updated_at: string | Date;
}

export function historianAggregateOut(a: HistorianAggregateRow) {
  return {
    id: a.id,
    machine_id: a.machine_id,
    parameter_definition_id: a.parameter_definition_id,
    bucket_start: a.bucket_start,
    bucket_size: a.bucket_size,
    method: a.method,
    value: Number(a.value),
    sample_count: a.sample_count,
    is_demo: a.is_demo,
    created_at: a.created_at,
  };
}

export interface OperationalIssueRow {
  id: string;
  organization_id: string;
  machine_id: string;
  title: string;
  description: string | null;
  source_type: string;
  source_id: string | null;
  severity: string;
  status: string;
  priority_band: string | null;
  priority_score: string | number | null;
  priority_confidence: string | number | null;
  priority_computed_at: string | Date | null;
  opened_at: string | Date;
  resolved_at: string | Date | null;
  closed_at: string | Date | null;
  is_demo: boolean;
  created_at: string | Date;
  updated_at: string | Date;
}

export function operationalIssueOut(i: OperationalIssueRow) {
  return {
    id: i.id,
    organization_id: i.organization_id,
    machine_id: i.machine_id,
    title: i.title,
    description: i.description,
    source_type: i.source_type,
    source_id: i.source_id,
    severity: i.severity,
    status: i.status,
    priority_band: i.priority_band,
    priority_score: i.priority_score === null ? null : Number(i.priority_score),
    priority_confidence: i.priority_confidence === null ? null : Number(i.priority_confidence),
    priority_computed_at: i.priority_computed_at,
    opened_at: i.opened_at,
    resolved_at: i.resolved_at,
    closed_at: i.closed_at,
    is_demo: i.is_demo,
    created_at: i.created_at,
    updated_at: i.updated_at,
  };
}

export interface OperationalIssueStatusHistoryRow {
  id: string;
  issue_id: string;
  from_status: string | null;
  to_status: string;
  note: string | null;
  changed_by: string | null;
  changed_at: string | Date;
}

export function operationalIssueStatusHistoryOut(h: OperationalIssueStatusHistoryRow) {
  return {
    id: h.id,
    issue_id: h.issue_id,
    from_status: h.from_status,
    to_status: h.to_status,
    note: h.note,
    changed_by: h.changed_by,
    changed_at: h.changed_at,
  };
}

// ---- Decision Support (batch 13, STEP17 Phase B equivalent) ----

export interface DecisionCaseRow {
  id: string;
  organization_id: string;
  machine_id: string;
  operational_issue_id: string | null;
  title: string;
  description: string | null;
  status: string;
  selected_option_id: string | null;
  decided_at: string | Date | null;
  decided_by: string | null;
  is_demo: boolean;
  created_at: string | Date;
  updated_at: string | Date;
  created_by: string | null;
  updated_by: string | null;
}

export function decisionCaseOut(c: DecisionCaseRow) {
  return {
    id: c.id,
    organization_id: c.organization_id,
    machine_id: c.machine_id,
    operational_issue_id: c.operational_issue_id,
    title: c.title,
    description: c.description,
    status: c.status,
    selected_option_id: c.selected_option_id,
    decided_at: c.decided_at,
    decided_by: c.decided_by,
    is_demo: c.is_demo,
    created_at: c.created_at,
    updated_at: c.updated_at,
    created_by: c.created_by,
  };
}

export interface DecisionCaseStatusHistoryRow {
  id: string;
  case_id: string;
  from_status: string | null;
  to_status: string;
  note: string | null;
  changed_by: string | null;
  changed_at: string | Date;
}

export function decisionCaseStatusHistoryOut(h: DecisionCaseStatusHistoryRow) {
  return {
    id: h.id,
    case_id: h.case_id,
    from_status: h.from_status,
    to_status: h.to_status,
    note: h.note,
    changed_by: h.changed_by,
    changed_at: h.changed_at,
  };
}

export interface DecisionEvidenceRow {
  id: string;
  case_id: string;
  evidence_type: string;
  source_id: string | null;
  summary: string;
  added_at: string | Date;
  added_by: string | null;
}

export function decisionEvidenceOut(e: DecisionEvidenceRow) {
  return {
    id: e.id,
    case_id: e.case_id,
    evidence_type: e.evidence_type,
    source_id: e.source_id,
    summary: e.summary,
    added_at: e.added_at,
    added_by: e.added_by,
  };
}

export interface DecisionOptionRow {
  id: string;
  case_id: string;
  title: string;
  description: string | null;
  action_type: string;
  estimated_cost: string | number | null;
  estimated_duration_hours: string | number | null;
  pros: unknown;
  cons: unknown;
  is_demo: boolean;
  created_at: string | Date;
  updated_at: string | Date;
  created_by: string | null;
}

export function decisionOptionOut(o: DecisionOptionRow) {
  return {
    id: o.id,
    case_id: o.case_id,
    title: o.title,
    description: o.description,
    action_type: o.action_type,
    estimated_cost: o.estimated_cost !== null ? Number(o.estimated_cost) : null,
    estimated_duration_hours: o.estimated_duration_hours !== null ? Number(o.estimated_duration_hours) : null,
    pros: o.pros ?? [],
    cons: o.cons ?? [],
    is_demo: o.is_demo,
    created_at: o.created_at,
    updated_at: o.updated_at,
  };
}

export interface DecisionSimulationRow {
  id: string;
  option_id: string;
  analytics_scenario_id: string | null;
  kpi_code: string;
  is_estimate_only: boolean;
  baseline_value: string | number | null;
  hypothetical_value: string | number | null;
  delta: string | number | null;
  notes: string | null;
  created_at: string | Date;
  created_by: string | null;
}

export function decisionSimulationOut(s: DecisionSimulationRow) {
  return {
    id: s.id,
    option_id: s.option_id,
    analytics_scenario_id: s.analytics_scenario_id,
    kpi_code: s.kpi_code,
    is_estimate_only: s.is_estimate_only,
    baseline_value: s.baseline_value !== null ? Number(s.baseline_value) : null,
    hypothetical_value: s.hypothetical_value !== null ? Number(s.hypothetical_value) : null,
    delta: s.delta !== null ? Number(s.delta) : null,
    notes: s.notes,
    created_at: s.created_at,
  };
}

export interface DecisionApprovalRow {
  id: string;
  case_id: string;
  action: string;
  selected_option_id: string | null;
  superseded_by_case_id: string | null;
  notes: string | null;
  decided_by: string;
  decided_at: string | Date;
}

export function decisionApprovalOut(a: DecisionApprovalRow) {
  return {
    id: a.id,
    case_id: a.case_id,
    action: a.action,
    selected_option_id: a.selected_option_id,
    superseded_by_case_id: a.superseded_by_case_id,
    notes: a.notes,
    decided_by: a.decided_by,
    decided_at: a.decided_at,
  };
}

export interface DecisionActionRow {
  id: string;
  case_id: string;
  option_id: string;
  action_type: string;
  status: string;
  work_order_id: string | null;
  maintenance_request_id: string | null;
  notes: string | null;
  created_at: string | Date;
  updated_at: string | Date;
  created_by: string | null;
}

export function decisionActionOut(a: DecisionActionRow) {
  return {
    id: a.id,
    case_id: a.case_id,
    option_id: a.option_id,
    action_type: a.action_type,
    status: a.status,
    work_order_id: a.work_order_id,
    maintenance_request_id: a.maintenance_request_id,
    notes: a.notes,
    created_at: a.created_at,
    updated_at: a.updated_at,
  };
}

// ---- Decision Support Phase C (batch 14, STEP17 Phase C equivalent) ----

export interface DecisionVerificationRow {
  id: string;
  organization_id: string;
  case_id: string;
  action_id: string;
  kpi_code: string;
  completed_at: string | Date;
  before_period_start: string | Date;
  before_period_end: string | Date;
  after_period_start: string | Date;
  after_period_end: string | Date;
  before_value: string | number | null;
  before_points: number;
  after_value: string | number | null;
  after_points: number;
  absolute_change: string | number | null;
  relative_pct_change: string | number | null;
  result: string;
  narrative: string;
  is_latest: boolean;
  supersedes_id: string | null;
  is_demo: boolean;
  created_at: string | Date;
  updated_at: string | Date;
  created_by: string | null;
  updated_by: string | null;
}

export function decisionVerificationOut(v: DecisionVerificationRow) {
  return {
    id: v.id,
    case_id: v.case_id,
    action_id: v.action_id,
    kpi_code: v.kpi_code,
    completed_at: v.completed_at,
    before_period: { start: v.before_period_start, end: v.before_period_end },
    after_period: { start: v.after_period_start, end: v.after_period_end },
    before_value: v.before_value !== null ? Number(v.before_value) : null,
    before_points: v.before_points,
    after_value: v.after_value !== null ? Number(v.after_value) : null,
    after_points: v.after_points,
    absolute_change: v.absolute_change !== null ? Number(v.absolute_change) : null,
    relative_pct_change: v.relative_pct_change !== null ? Number(v.relative_pct_change) : null,
    result: v.result,
    narrative: v.narrative,
    is_latest: v.is_latest,
    created_at: v.created_at,
  };
}

export interface ImpactValue {
  available: boolean;
  value: number | null;
  message: string;
}

export interface DecisionEffectivenessRow {
  id: string;
  organization_id: string;
  case_id: string;
  verification_id: string;
  production_impact: ImpactValue;
  maintenance_impact: ImpactValue;
  energy_impact: ImpactValue;
  emission_impact: ImpactValue;
  is_latest: boolean;
  supersedes_id: string | null;
  is_demo: boolean;
  created_at: string | Date;
  updated_at: string | Date;
}

export function decisionEffectivenessOut(e: DecisionEffectivenessRow) {
  return {
    id: e.id,
    case_id: e.case_id,
    verification_id: e.verification_id,
    production_impact: e.production_impact,
    maintenance_impact: e.maintenance_impact,
    energy_impact: e.energy_impact,
    emission_impact: e.emission_impact,
    is_latest: e.is_latest,
    created_at: e.created_at,
  };
}

export interface DecisionKnowledgeRow {
  id: string;
  organization_id: string;
  case_id: string;
  verification_id: string;
  machine_id: string;
  title: string;
  issue_summary: string | null;
  action_taken_summary: string;
  outcome_summary: string;
  result: string;
  disclaimer: string;
  is_latest: boolean;
  supersedes_id: string | null;
  is_demo: boolean;
  created_at: string | Date;
  updated_at: string | Date;
}

export function decisionKnowledgeOut(k: DecisionKnowledgeRow) {
  return {
    id: k.id,
    case_id: k.case_id,
    verification_id: k.verification_id,
    machine_id: k.machine_id,
    title: k.title,
    issue_summary: k.issue_summary,
    action_taken_summary: k.action_taken_summary,
    outcome_summary: k.outcome_summary,
    result: k.result,
    disclaimer: k.disclaimer,
    created_at: k.created_at,
  };
}

export interface DecisionFeedbackRow {
  id: string;
  organization_id: string;
  case_id: string;
  feedback_text: string;
  usefulness_rating: number | null;
  is_informational_only: boolean;
  is_demo: boolean;
  created_at: string | Date;
  created_by: string | null;
}

export function decisionFeedbackOut(f: DecisionFeedbackRow) {
  return {
    id: f.id,
    case_id: f.case_id,
    feedback_text: f.feedback_text,
    usefulness_rating: f.usefulness_rating,
    is_informational_only: f.is_informational_only,
    created_at: f.created_at,
  };
}

export interface EscalationRuleRow {
  id: string;
  organization_id: string;
  trigger_type: string;
  threshold_hours: number;
  is_active: boolean;
  description: string | null;
  is_demo: boolean;
  created_at: string | Date;
  updated_at: string | Date;
  created_by: string | null;
  updated_by: string | null;
}

export function escalationRuleOut(r: EscalationRuleRow) {
  return {
    id: r.id,
    trigger_type: r.trigger_type,
    threshold_hours: r.threshold_hours,
    is_active: r.is_active,
    description: r.description,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

export interface EscalationEventRow {
  id: string;
  organization_id: string;
  rule_id: string;
  trigger_type: string;
  subject_type: string;
  subject_id: string;
  subject_key: string;
  message: string;
  triggered_at: string | Date;
  resolved_at: string | Date | null;
  resolved_by: string | null;
  resolution_note: string | null;
  is_demo: boolean;
  created_at: string | Date;
  updated_at: string | Date;
}

export function escalationEventOut(e: EscalationEventRow) {
  return {
    id: e.id,
    rule_id: e.rule_id,
    trigger_type: e.trigger_type,
    subject_type: e.subject_type,
    subject_id: e.subject_id,
    message: e.message,
    triggered_at: e.triggered_at,
    resolved_at: e.resolved_at,
    resolved_by: e.resolved_by,
    resolution_note: e.resolution_note,
  };
}

export interface NotificationEventRow {
  id: string;
  organization_id: string;
  user_id: string;
  event_type: string;
  channel: string;
  dispatch_status: string;
  subject_type: string;
  subject_id: string;
  title: string;
  body: string | null;
  read_at: string | Date | null;
  is_demo: boolean;
  created_at: string | Date;
}

export function notificationEventOut(n: NotificationEventRow) {
  return {
    id: n.id,
    event_type: n.event_type,
    channel: n.channel,
    dispatch_status: n.dispatch_status,
    subject_type: n.subject_type,
    subject_id: n.subject_id,
    title: n.title,
    body: n.body,
    read_at: n.read_at,
    created_at: n.created_at,
  };
}

export interface OperationalInsightRow {
  id: string;
  organization_id: string;
  machine_id: string | null;
  insight_type: string;
  title: string;
  narrative: string;
  supporting_data: unknown;
  generated_by: string;
  is_latest: boolean;
  supersedes_id: string | null;
  is_demo: boolean;
  created_at: string | Date;
  updated_at: string | Date;
}

// Session Security (batch 15)
export interface UserSessionRow {
  id: string;
  user_id: string;
  jti: string | null;
  ip_address: string | null;
  user_agent: string | null;
  expires_at: string | Date;
  last_used_at: string | Date | null;
  revoked: boolean;
  created_at: string | Date;
}

export function userSessionOut(s: UserSessionRow, currentJti: string) {
  return {
    id: s.id,
    ip_address: s.ip_address,
    user_agent: s.user_agent,
    created_at: s.created_at,
    last_used_at: s.last_used_at,
    expires_at: s.expires_at,
    is_current: s.jti === currentJti,
  };
}

export function operationalInsightOut(i: OperationalInsightRow) {
  return {
    id: i.id,
    machine_id: i.machine_id,
    insight_type: i.insight_type,
    title: i.title,
    narrative: i.narrative,
    supporting_data: i.supporting_data ?? null,
    generated_by: i.generated_by,
    created_at: i.created_at,
  };
}

// Fuel & Energy Pricing + Emission Factor Administration (batch 14) --
// see db/migrations/20261203180000_add_fuel_energy_pricing_emission_admin.sql
// for the full disclosed-deviations header this batch follows.
export interface FuelPriceRow {
  id: string;
  fuel_type_id: string;
  organization_id: string | null;
  price: string | number;
  currency: string;
  unit: string;
  source: string;
  source_reference: string | null;
  effective_date: string | Date;
  expiry_date: string | Date | null;
  is_active: boolean;
  is_demo: boolean;
  created_at: string | Date;
}

export function fuelPriceOut(p: FuelPriceRow) {
  return {
    id: p.id,
    fuel_type_id: p.fuel_type_id,
    organization_id: p.organization_id,
    price: typeof p.price === "string" ? parseFloat(p.price) : p.price,
    currency: p.currency,
    unit: p.unit,
    source: p.source,
    source_reference: p.source_reference,
    effective_date: toDateStr(p.effective_date),
    expiry_date: p.expiry_date ? toDateStr(p.expiry_date) : null,
    is_active: p.is_active,
    is_demo: p.is_demo,
    created_at: p.created_at,
  };
}

export interface EnergyPriceRow {
  id: string;
  organization_id: string | null;
  energy_type: string;
  price: string | number;
  currency: string;
  unit: string;
  source: string;
  source_reference: string | null;
  effective_date: string | Date;
  expiry_date: string | Date | null;
  is_active: boolean;
  is_demo: boolean;
  created_at: string | Date;
}

export function energyPriceOut(p: EnergyPriceRow) {
  return {
    id: p.id,
    organization_id: p.organization_id,
    energy_type: p.energy_type,
    price: typeof p.price === "string" ? parseFloat(p.price) : p.price,
    currency: p.currency,
    unit: p.unit,
    source: p.source,
    source_reference: p.source_reference,
    effective_date: toDateStr(p.effective_date),
    expiry_date: p.expiry_date ? toDateStr(p.expiry_date) : null,
    is_active: p.is_active,
    is_demo: p.is_demo,
    created_at: p.created_at,
  };
}

export interface GwpFactorRow {
  id: string;
  gas: string;
  gwp_version: string;
  value: string | number;
  source: string;
  is_demo: boolean;
  created_at: string | Date;
}

export function gwpFactorOut(g: GwpFactorRow) {
  return {
    id: g.id,
    gas: g.gas,
    gwp_version: g.gwp_version,
    value: typeof g.value === "string" ? parseFloat(g.value) : g.value,
    source: g.source,
    is_demo: g.is_demo,
    created_at: g.created_at,
  };
}

export interface EmissionFactorRow {
  id: string;
  fuel_type_code: number;
  fuel_type_id: string | null;
  organization_id: string | null;
  fuel_name: string;
  co2_kg_per_gj: string | number;
  ch4_kg_per_gj: string | number;
  n2o_kg_per_gj: string | number;
  gwp_ch4: string | number;
  gwp_n2o: string | number;
  is_active: boolean;
  is_demo: boolean;
  created_at: string | Date;
}

export function emissionFactorOut(e: EmissionFactorRow) {
  return {
    id: e.id,
    fuel_type_code: e.fuel_type_code,
    fuel_type_id: e.fuel_type_id,
    organization_id: e.organization_id,
    fuel_name: e.fuel_name,
    co2_kg_per_gj: typeof e.co2_kg_per_gj === "string" ? parseFloat(e.co2_kg_per_gj) : e.co2_kg_per_gj,
    ch4_kg_per_gj: typeof e.ch4_kg_per_gj === "string" ? parseFloat(e.ch4_kg_per_gj) : e.ch4_kg_per_gj,
    n2o_kg_per_gj: typeof e.n2o_kg_per_gj === "string" ? parseFloat(e.n2o_kg_per_gj) : e.n2o_kg_per_gj,
    gwp_ch4: typeof e.gwp_ch4 === "string" ? parseFloat(e.gwp_ch4) : e.gwp_ch4,
    gwp_n2o: typeof e.gwp_n2o === "string" ? parseFloat(e.gwp_n2o) : e.gwp_n2o,
    is_active: e.is_active,
    is_demo: e.is_demo,
    created_at: e.created_at,
  };
}
