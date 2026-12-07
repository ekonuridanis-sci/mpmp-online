// Same-origin now that the backend lives in this Next.js app's own API
// routes (app/api/v1/**/route.ts) instead of a separate FastAPI service.
const BASE = "/api/v1";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem("mpmp_token");
  } catch {
    return null;
  }
}

export function setToken(token: string) {
  try {
    window.localStorage.setItem("mpmp_token", token);
  } catch {}
}

export function clearToken() {
  try {
    window.localStorage.removeItem("mpmp_token");
  } catch {}
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    let body: any = {};
    try {
      body = await res.json();
    } catch {}
    const message = body?.error?.message || res.statusText;
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  login: (email: string, password: string) =>
    request<{ access_token: string; user: any } | { mfa_required: true; challenge_token: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  me: () => request<any>("/auth/me"),

  // Authentication & Session Security (batch 15)
  mfaChallenge: (challengeToken: string, code: string) =>
    request<{ access_token: string; user: any }>("/auth/mfa/challenge", { method: "POST", body: JSON.stringify({ challenge_token: challengeToken, code }) }),
  mfaStatus: () => request<{ status: string }>("/auth/mfa/status"),
  mfaEnroll: () => request<{ secret: string; otpauth_uri: string; qr_code_data_url: string }>("/auth/mfa/enroll", { method: "POST" }),
  mfaVerify: (code: string) => request<{ status: string; recovery_codes: string[] }>("/auth/mfa/verify", { method: "POST", body: JSON.stringify({ code }) }),
  mfaDisable: (password: string) => request<{ status: string }>("/auth/mfa/disable", { method: "POST", body: JSON.stringify({ password }) }),
  logout: () => request<void>("/auth/logout", { method: "POST" }),
  listSessions: () => request<any[]>("/auth/sessions"),
  revokeSession: (id: string) => request<void>(`/auth/sessions/${id}`, { method: "DELETE" }),
  revokeOtherSessions: () => request<{ revoked_count: number }>("/auth/sessions/revoke-others", { method: "POST" }),
  // Password Policy & self-service password change (batch 16)
  changePassword: (currentPassword: string, newPassword: string) =>
    request<void>("/auth/change-password", { method: "POST", body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }) }),
  dashboardSummary: () => request<any>("/dashboard/summary"),
  dashboardEfficiencySeries: (machineId: string, periodPreset?: string) => {
    const qs = new URLSearchParams({ machine_id: machineId });
    if (periodPreset) qs.set("period_preset", periodPreset);
    return request<any>(`/dashboard/efficiency-series?${qs.toString()}`);
  },
  energySummary: () => request<any>("/energy/summary"),
  emissionsSummary: () => request<any>("/emissions/summary"),
  listMachines: () => request<any[]>("/machines"),
  getMachine: (id: string) => request<any>(`/machines/${id}`),
  resetDemoData: (id: string) => request<{ machine_id: string; deleted_batches: number; deleted_alerts: number }>(`/machines/${id}/demo-data`, { method: "DELETE" }),
  listMachineParameters: (id: string) => request<any[]>(`/machines/${id}/parameters`),
  listBatches: (machineId: string) => request<any[]>(`/measurement-batches?machine_id=${machineId}`),
  getBatch: (id: string) => request<any>(`/measurement-batches/${id}`),
  createBatch: (machineId: string, code: string, periodDate: string) =>
    request<any>("/measurement-batches", {
      method: "POST",
      body: JSON.stringify({ machine_id: machineId, code, period_date: periodDate }),
    }),
  setMeasurements: (batchId: string, values: Record<string, number>) =>
    request<any>(`/measurement-batches/${batchId}/measurements`, {
      method: "PUT",
      body: JSON.stringify({ values }),
    }),
  validateBatch: (batchId: string) => request<any>(`/measurement-batches/${batchId}/validate`, { method: "POST" }),
  calculateBatch: (batchId: string) => request<any>(`/measurement-batches/${batchId}/calculate`, { method: "POST" }),
  lockBatch: (batchId: string) => request<any>(`/measurement-batches/${batchId}/lock`, { method: "POST" }),
  listResults: (params: { batchId?: string; machineId?: string }) => {
    const qs = new URLSearchParams();
    if (params.batchId) qs.set("batch_id", params.batchId);
    if (params.machineId) qs.set("machine_id", params.machineId);
    return request<any[]>(`/calculation-results?${qs.toString()}`);
  },
  // Alerts
  alertsSummary: () => request<any>("/alerts/summary"),
  listAlerts: (status?: string) => request<any[]>(`/alerts${status ? `?status=${status}` : ""}`),
  acknowledgeAlert: (id: string) => request<any>(`/alerts/${id}/acknowledge`, { method: "POST" }),
  // Maintenance
  listMaintenanceRequests: (machineId?: string) =>
    request<any[]>(`/maintenance/requests${machineId ? `?machine_id=${machineId}` : ""}`),
  createMaintenanceRequest: (data: { machine_id: string; problem_description: string; severity: string; source_type?: string; alert_id?: string }) =>
    request<any>("/maintenance/requests", { method: "POST", body: JSON.stringify(data) }),
  approveMaintenanceRequest: (id: string) => request<any>(`/maintenance/requests/${id}/approve`, { method: "POST" }),
  convertToWorkOrder: (id: string, title: string) =>
    request<any>(`/maintenance/requests/${id}/convert-to-work-order`, { method: "POST", body: JSON.stringify({ title }) }),
  listWorkOrders: (machineId?: string) => request<any[]>(`/work-orders${machineId ? `?machine_id=${machineId}` : ""}`),
  scheduleWorkOrder: (id: string, date: string) =>
    request<any>(`/work-orders/${id}/schedule`, { method: "POST", body: JSON.stringify({ scheduled_date: date }) }),
  startWorkOrder: (id: string) => request<any>(`/work-orders/${id}/start`, { method: "POST" }),
  completeWorkOrder: (id: string, notes?: string) =>
    request<any>(`/work-orders/${id}/complete`, { method: "POST", body: JSON.stringify({ notes }) }),
  closeWorkOrder: (id: string) => request<any>(`/work-orders/${id}/close`, { method: "POST" }),
  // Imports & reports (binary downloads / multipart upload need the token directly)
  downloadUrl: (path: string) => `${BASE}${path}`,
  authHeaders: (): Record<string, string> => {
    const token = getToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  },
  // Users
  listUsers: () => request<any[]>("/users"),
  createUser: (data: { email: string; full_name: string; password: string; organization_id?: string; role_names?: string[] }) =>
    request<any>("/users", { method: "POST", body: JSON.stringify(data) }),
  updateUser: (id: string, data: { full_name?: string; is_active?: boolean; organization_id?: string }) =>
    request<any>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteUser: (id: string) => request<void>(`/users/${id}`, { method: "DELETE" }),
  assignRoles: (id: string, roleNames: string[]) =>
    request<any>(`/users/${id}/roles`, { method: "POST", body: JSON.stringify({ role_names: roleNames }) }),
  resetUserPassword: (id: string, newPassword: string) =>
    request<void>(`/users/${id}/reset-password`, { method: "POST", body: JSON.stringify({ new_password: newPassword }) }),
  // Organizations
  listOrganizations: () => request<any[]>("/organizations"),
  createOrganization: (data: { name: string; code: string }) =>
    request<any>("/organizations", { method: "POST", body: JSON.stringify(data) }),
  updateOrganization: (id: string, data: { name?: string; status?: string }) =>
    request<any>(`/organizations/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteOrganization: (id: string) => request<void>(`/organizations/${id}`, { method: "DELETE" }),
  // Settings
  listSettings: () => request<any[]>("/settings"),
  updateSetting: (key: string, value: string) =>
    request<any>(`/settings/${encodeURIComponent(key)}`, { method: "PATCH", body: JSON.stringify({ value }) }),
  // API clients & keys
  listApiClients: () => request<any[]>("/security/api-clients"),
  createApiClient: (data: { name: string; description?: string; organization_id?: string }) =>
    request<any>("/security/api-clients", { method: "POST", body: JSON.stringify(data) }),
  listApiKeys: (clientId: string) => request<any[]>(`/security/api-clients/${clientId}/keys`),
  createApiKey: (data: { api_client_id: string; scopes: string[]; expires_at?: string }) =>
    request<any>("/security/api-keys", { method: "POST", body: JSON.stringify(data) }),
  revokeApiKey: (id: string) => request<any>(`/security/api-keys/${id}/revoke`, { method: "POST" }),
  rotateApiKey: (id: string) => request<any>(`/security/api-keys/${id}/rotate`, { method: "POST" }),
  // Sites
  listSites: () => request<any[]>("/sites"),
  createSite: (data: { name: string; code: string }) => request<any>("/sites", { method: "POST", body: JSON.stringify(data) }),
  updateSite: (id: string, data: { name?: string; status?: string }) => request<any>(`/sites/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteSite: (id: string) => request<void>(`/sites/${id}`, { method: "DELETE" }),
  // Areas
  listAreas: () => request<any[]>("/areas"),
  createArea: (data: { site_id: string; parent_id?: string; name: string; code: string }) => request<any>("/areas", { method: "POST", body: JSON.stringify(data) }),
  updateArea: (id: string, data: { name?: string; status?: string }) => request<any>(`/areas/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteArea: (id: string) => request<void>(`/areas/${id}`, { method: "DELETE" }),
  // Fuel
  listFuelTypes: () => request<any[]>("/fuel-types"),
  createFuelType: (data: { code: string; name: string; description?: string }) => request<any>("/fuel-types", { method: "POST", body: JSON.stringify(data) }),
  listFuelProperties: (fuelTypeId: string) => request<any[]>(`/fuel-types/${fuelTypeId}/properties`),
  createFuelProperty: (fuelTypeId: string, data: { property_type: string; value: number; unit: string; source: string; effective_date: string }) =>
    request<any>(`/fuel-types/${fuelTypeId}/properties`, { method: "POST", body: JSON.stringify(data) }),
  // Spare parts
  listSpareParts: () => request<any[]>("/spare-parts"),
  createSparePart: (data: { part_number: string; name: string; category?: string; unit: string; min_stock?: number; current_stock?: number; reorder_point?: number }) =>
    request<any>("/spare-parts", { method: "POST", body: JSON.stringify(data) }),
  // Technicians
  listTechnicians: () => request<any[]>("/technicians"),
  createTechnician: (data: { code: string; name: string; team?: string; department?: string; skill_category?: string; skill_level?: string }) =>
    request<any>("/technicians", { method: "POST", body: JSON.stringify(data) }),
  // Work orders
  getWorkOrder: (id: string) => request<any>(`/work-orders/${id}`),
  createWorkOrder: (data: { machine_id: string; title: string; maintenance_type?: string; priority?: string; notes?: string }) =>
    request<any>("/work-orders", { method: "POST", body: JSON.stringify(data) }),
  // Machine types (reference)
  listMachineTypes: () => request<any[]>("/machine-types"),
  // Alert rules
  listAlertRules: () => request<any[]>("/alert-rules"),
  createAlertRule: (data: { code: string; name: string; kpi_code: string; direction: string; warning_threshold?: number; critical_threshold?: number }) =>
    request<any>("/alert-rules", { method: "POST", body: JSON.stringify(data) }),
  updateAlertRule: (id: string, data: { name?: string; warning_threshold?: number; critical_threshold?: number; is_active?: boolean }) =>
    request<any>(`/alert-rules/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteAlertRule: (id: string) => request<void>(`/alert-rules/${id}`, { method: "DELETE" }),
  // Condition rules
  listConditionRules: (machineTypeId?: string) => request<any[]>(`/condition-rules${machineTypeId ? `?machine_type_id=${machineTypeId}` : ""}`),
  createConditionRule: (data: {
    code: string; name: string; machine_type_id: string; target_code: string; rule_type: string;
    warning_threshold?: number; critical_threshold?: number; resulting_status: string; alert_severity: string;
  }) => request<any>("/condition-rules", { method: "POST", body: JSON.stringify(data) }),
  updateConditionRule: (id: string, data: { name?: string; warning_threshold?: number; critical_threshold?: number; is_enabled?: boolean }) =>
    request<any>(`/condition-rules/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  // Failure codes & events
  listFailureCodes: () => request<any[]>("/failure-codes"),
  createFailureCode: (data: { code: string; category: string; description?: string }) =>
    request<any>("/failure-codes", { method: "POST", body: JSON.stringify(data) }),
  listFailureEvents: (machineId?: string) => request<any[]>(`/failure-events${machineId ? `?machine_id=${machineId}` : ""}`),
  createFailureEvent: (data: { machine_id: string; failure_code_id: string; detected_at: string; severity: string; description?: string }) =>
    request<any>("/failure-events", { method: "POST", body: JSON.stringify(data) }),
  // Maintenance recommendations
  listMaintenanceRecommendations: () => request<any[]>("/maintenance-recommendations"),
  createMaintenanceRecommendation: (data: { machine_id: string; condition_rule_id?: string; recommended_action: string; urgency: string }) =>
    request<any>("/maintenance-recommendations", { method: "POST", body: JSON.stringify(data) }),
  reviewRecommendation: (id: string) => request<any>(`/maintenance-recommendations/${id}/review`, { method: "POST" }),
  approveRecommendation: (id: string) => request<any>(`/maintenance-recommendations/${id}/approve`, { method: "POST" }),
  rejectRecommendation: (id: string, reason: string) =>
    request<any>(`/maintenance-recommendations/${id}/reject`, { method: "POST", body: JSON.stringify({ rejection_reason: reason }) }),
  // Manual overrides
  listManualOverrides: (machineId?: string) => request<any[]>(`/manual-overrides${machineId ? `?machine_id=${machineId}` : ""}`),
  createManualOverride: (data: { machine_id: string; parameter_id: string; original_value?: number; override_value: number; reason: string; expires_at?: string }) =>
    request<any>("/manual-overrides", { method: "POST", body: JSON.stringify(data) }),
  revokeManualOverride: (id: string) => request<any>(`/manual-overrides/${id}/revoke`, { method: "POST" }),
  // Assets (basic EAM)
  listAssets: (parentAssetId?: string) => request<any[]>(`/assets${parentAssetId ? `?parent_asset_id=${parentAssetId}` : ""}`),
  getAsset: (id: string) => request<any>(`/assets/${id}`),
  createAsset: (data: {
    asset_code: string; asset_name: string; asset_type: string; organization_id?: string; site_id?: string;
    area_id?: string; parent_asset_id?: string; machine_id?: string; asset_category?: string; manufacturer?: string;
    model?: string; serial_number?: string; year_manufactured?: number; installation_date?: string;
    commissioning_date?: string; location?: string; status?: string; description?: string;
    // criticality is intentionally not accepted here -- see
    // /assets/[id]/criticality (recordAssetCriticality) instead.
  }) => request<any>("/assets", { method: "POST", body: JSON.stringify(data) }),
  updateAsset: (id: string, data: { asset_name?: string; status?: string; description?: string }) =>
    request<any>(`/assets/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteAsset: (id: string) => request<void>(`/assets/${id}`, { method: "DELETE" }),
  listAssetSpecifications: (assetId: string) => request<any[]>(`/assets/${assetId}/specifications`),
  createAssetSpecification: (assetId: string, data: { specification_code: string; specification_name: string; value: string; unit?: string; source?: string; effective_date: string }) =>
    request<any>(`/assets/${assetId}/specifications`, { method: "POST", body: JSON.stringify(data) }),
  listAssetDocuments: (assetId: string) => request<any[]>(`/assets/${assetId}/documents`),
  createAssetDocument: (assetId: string, data: { document_type: string; title: string; description?: string; reference_url?: string; effective_date?: string; expiry_date?: string }) =>
    request<any>(`/assets/${assetId}/documents`, { method: "POST", body: JSON.stringify(data) }),
  listAssetWarranties: (assetId: string) => request<any[]>(`/assets/${assetId}/warranties`),
  createAssetWarranty: (assetId: string, data: { provider: string; warranty_type: string; start_date: string; end_date: string; coverage?: string; terms?: string }) =>
    request<any>(`/assets/${assetId}/warranties`, { method: "POST", body: JSON.stringify(data) }),
  listAssetCosts: (assetId: string) => request<any[]>(`/assets/${assetId}/costs`),
  createAssetCost: (assetId: string, data: { cost_type: string; description?: string; amount: number; currency?: string; incurred_at: string }) =>
    request<any>(`/assets/${assetId}/costs`, { method: "POST", body: JSON.stringify(data) }),

  // Assets (EAM extensions -- batch 10)
  listAssetRelationships: (assetId: string) => request<any[]>(`/assets/${assetId}/relationships`),
  createAssetRelationship: (assetId: string, data: { related_asset_id: string; relationship_type: string; notes?: string; effective_from?: string }) =>
    request<any>(`/assets/${assetId}/relationships`, { method: "POST", body: JSON.stringify(data) }),
  endAssetRelationship: (relationshipId: string) =>
    request<any>(`/asset-relationships/${relationshipId}/end`, { method: "POST" }),
  getAssetDependencyGraph: (assetId: string, maxDepth?: number) =>
    request<any>(`/assets/${assetId}/dependency-graph${maxDepth ? `?max_depth=${maxDepth}` : ""}`),
  getAssetBillOfMaterials: (assetId: string, maxDepth?: number) =>
    request<any>(`/assets/${assetId}/bill-of-materials${maxDepth ? `?max_depth=${maxDepth}` : ""}`),

  listAssetCriticalityHistory: (assetId: string) => request<any[]>(`/assets/${assetId}/criticality`),
  recordAssetCriticality: (assetId: string, data: { criticality_level: string; score?: number; criteria: string }) =>
    request<any>(`/assets/${assetId}/criticality`, { method: "POST", body: JSON.stringify(data) }),

  listAssetIdentifiers: (assetId: string) => request<any[]>(`/assets/${assetId}/identifiers`),
  createAssetIdentifier: (assetId: string, data: { identifier_type: string; value: string; is_primary?: boolean }) =>
    request<any>(`/assets/${assetId}/identifiers`, { method: "POST", body: JSON.stringify(data) }),

  listAssetServiceContracts: (assetId: string) => request<any[]>(`/assets/${assetId}/service-contracts`),
  createAssetServiceContract: (assetId: string, data: { provider: string; contract_type: string; start_date: string; end_date: string; coverage?: string; cost?: number; currency?: string }) =>
    request<any>(`/assets/${assetId}/service-contracts`, { method: "POST", body: JSON.stringify(data) }),

  listAssetCalibrationRecords: (assetId: string) => request<any[]>(`/assets/${assetId}/calibration-records`),
  createAssetCalibrationRecord: (assetId: string, data: { calibrated_by?: string; calibration_date: string; next_due_date?: string; result_status: string; standard_used?: string; certificate_reference?: string; notes?: string }) =>
    request<any>(`/assets/${assetId}/calibration-records`, { method: "POST", body: JSON.stringify(data) }),

  listAssetSpareParts: (assetId: string) => request<any[]>(`/assets/${assetId}/spare-parts`),
  linkAssetSparePart: (assetId: string, data: { spare_part_id: string; quantity_required?: number; notes?: string }) =>
    request<any>(`/assets/${assetId}/spare-parts`, { method: "POST", body: JSON.stringify(data) }),

  listAssetLifecycleEvents: (assetId: string) => request<any[]>(`/assets/${assetId}/lifecycle-events`),
  createAssetLifecycleEvent: (assetId: string, data: { event_type: string; event_date: string; description?: string; performed_by?: string; related_work_order_id?: string }) =>
    request<any>(`/assets/${assetId}/lifecycle-events`, { method: "POST", body: JSON.stringify(data) }),

  getAssetHealthProfile: (assetId: string) => request<any>(`/assets/${assetId}/health-profile`),
  getAssetRiskFoundation: (assetId: string) => request<any>(`/assets/${assetId}/risk-foundation`),
  getAssetMaintenanceHistory: (assetId: string) => request<any>(`/assets/${assetId}/maintenance`),
  getAssetFailureHistory: (assetId: string) => request<any>(`/assets/${assetId}/failure`),
  getAssetConditionHistory: (assetId: string) => request<any>(`/assets/${assetId}/condition`),

  replaceAsset: (assetId: string, data: { new_asset_id: string; notes?: string }) =>
    request<any>(`/assets/${assetId}/replace`, { method: "POST", body: JSON.stringify(data) }),
  checkAssetDecommission: (assetId: string) => request<any>(`/assets/${assetId}/decommission-check`),
  decommissionAsset: (assetId: string, data?: { override?: boolean; reason?: string }) =>
    request<any>(`/assets/${assetId}/decommission`, { method: "POST", body: JSON.stringify(data ?? {}) }),
  listAuditLogs: (limit?: number) => request<any[]>(`/audit-logs${limit ? `?limit=${limit}` : ""}`),
  listDataSources: () => request<any[]>("/data-sources"),
  createDataSource: (data: {
    source_code: string; source_name: string; source_type: string; organization_id?: string;
    site_id?: string; area_id?: string; machine_id?: string; description?: string;
  }) => request<any>("/data-sources", { method: "POST", body: JSON.stringify(data) }),
  updateDataSource: (id: string, data: { source_name?: string; description?: string; status?: string }) =>
    request<any>(`/data-sources/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteDataSource: (id: string) => request<void>(`/data-sources/${id}`, { method: "DELETE" }),
  listDataTags: (dataSourceId?: string) => request<any[]>(`/data-tags${dataSourceId ? `?data_source_id=${dataSourceId}` : ""}`),
  createDataTag: (data: {
    data_source_id: string; tag_code: string; tag_name: string; machine_id?: string; parameter_id?: string;
    external_tag?: string; description?: string; data_type: string; unit?: string; raw_unit?: string;
    scale_factor?: number; offset?: number;
  }) => request<any>("/data-tags", { method: "POST", body: JSON.stringify(data) }),
  updateDataTag: (id: string, data: { tag_name?: string; description?: string; status?: string }) =>
    request<any>(`/data-tags/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteDataTag: (id: string) => request<void>(`/data-tags/${id}`, { method: "DELETE" }),
  listDiagnosticRules: (machineTypeId?: string) => request<any[]>(`/diagnostic-rules${machineTypeId ? `?machine_type_id=${machineTypeId}` : ""}`),
  createDiagnosticRule: (data: {
    code: string; name: string; machine_type_id: string; description?: string; conditions: any[];
    potential_causes: string; recommended_inspections: string; base_confidence: number;
    severity_points?: number; support_points_per_condition?: number; persistence_points_per_hour?: number; recurrence_points?: number;
  }) => request<any>("/diagnostic-rules", { method: "POST", body: JSON.stringify(data) }),
  listDiagnosticResults: (params?: { machine_id?: string; status?: string }) => {
    const q = new URLSearchParams();
    if (params?.machine_id) q.set("machine_id", params.machine_id);
    if (params?.status) q.set("status", params.status);
    const qs = q.toString();
    return request<any[]>(`/diagnostic-results${qs ? `?${qs}` : ""}`);
  },
  raiseDiagnosticResult: (data: { diagnostic_rule_id: string; machine_id: string }) =>
    request<any>("/diagnostic-results", { method: "POST", body: JSON.stringify(data) }),
  updateDiagnosticResultStatus: (id: string, status: string) =>
    request<any>(`/diagnostic-results/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
  listDiagnosticActions: (diagnosticResultId: string) => request<any[]>(`/diagnostic-results/${diagnosticResultId}/actions`),
  createDiagnosticAction: (diagnosticResultId: string, data: { description: string; assigned_to?: string; due_date?: string }) =>
    request<any>(`/diagnostic-results/${diagnosticResultId}/actions`, { method: "POST", body: JSON.stringify(data) }),
  updateDiagnosticAction: (id: string, data: { status?: string; description?: string }) =>
    request<any>(`/diagnostic-actions/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  getMachineTimeline: (machineId: string) => request<any[]>(`/machines/${machineId}/timeline`),
  getMachineEvents: (machineId: string, limit?: number) => request<any[]>(`/machines/${machineId}/events${limit ? `?limit=${limit}` : ""}`),
  listAlertInvestigations: (alertId: string) => request<any[]>(`/alerts/${alertId}/investigations`),
  createAlertInvestigation: (alertId: string, data: { note: string }) =>
    request<any>(`/alerts/${alertId}/investigations`, { method: "POST", body: JSON.stringify(data) }),
  updateAlertInvestigation: (id: string, data: { note?: string; status?: string }) =>
    request<any>(`/alert-investigations/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  listNotificationRules: () => request<any[]>("/notification-rules"),
  createNotificationRule: (data: {
    name: string; organization_id?: string; machine_id?: string; minimum_severity: string;
    channel: string; recipients: string[]; escalation_delay_minutes?: number;
  }) => request<any>("/notification-rules", { method: "POST", body: JSON.stringify(data) }),
  updateNotificationRule: (id: string, data: { name?: string; is_enabled?: boolean }) =>
    request<any>(`/notification-rules/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteNotificationRule: (id: string) => request<void>(`/notification-rules/${id}`, { method: "DELETE" }),
  listAlertSuppressions: (machineId?: string) => request<any[]>(`/alert-suppressions${machineId ? `?machine_id=${machineId}` : ""}`),
  createAlertSuppression: (data: {
    scope: string; machine_id?: string; organization_id?: string; reason: string; notes?: string; starts_at: string; ends_at?: string;
  }) => request<any>("/alert-suppressions", { method: "POST", body: JSON.stringify(data) }),
  endAlertSuppression: (id: string) => request<any>(`/alert-suppressions/${id}/end`, { method: "POST" }),
  // Reporting Automation
  listReportDefinitions: () => request<any[]>("/report-definitions"),
  createReportDefinition: (data: {
    report_code: string; report_name: string; description?: string; report_type: string; scope_type: string;
    default_period: string; default_format?: string; organization_id?: string;
  }) => request<any>("/report-definitions", { method: "POST", body: JSON.stringify(data) }),
  updateReportDefinition: (id: string, data: { report_name?: string; description?: string; default_period?: string; default_format?: string; is_enabled?: boolean }) =>
    request<any>(`/report-definitions/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteReportDefinition: (id: string) => request<void>(`/report-definitions/${id}`, { method: "DELETE" }),
  listReportArchives: (params?: { report_type?: string; status?: string; latest_only?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.report_type) qs.set("report_type", params.report_type);
    if (params?.status) qs.set("status", params.status);
    if (params?.latest_only === false) qs.set("latest_only", "false");
    const q = qs.toString();
    return request<any[]>(`/report-archives${q ? `?${q}` : ""}`);
  },
  getReportArchive: (id: string) => request<any>(`/report-archives/${id}`),
  generateReport: (data: {
    report_definition_id?: string; report_type?: string; scope_type?: string; machine_id?: string; organization_id?: string; period_preset?: string;
  }) => request<any>("/report-archives", { method: "POST", body: JSON.stringify(data) }),
  regenerateReport: (id: string) => request<any>(`/report-archives/${id}/regenerate`, { method: "POST" }),
  downloadReportUrl: (id: string, format: "XLSX" | "CSV") => `${BASE}/report-archives/${id}/download?format=${format}`,
  listReportSchedules: () => request<any[]>("/report-schedules"),
  createReportSchedule: (data: {
    report_definition_id: string; name: string; frequency: string; period_preset: string; format?: string;
    recipients?: string[]; scope_type: string; machine_id?: string; organization_id?: string;
  }) => request<any>("/report-schedules", { method: "POST", body: JSON.stringify(data) }),
  updateReportSchedule: (id: string, data: { name?: string; frequency?: string; period_preset?: string; format?: string; recipients?: string[]; status?: string }) =>
    request<any>(`/report-schedules/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteReportSchedule: (id: string) => request<void>(`/report-schedules/${id}`, { method: "DELETE" }),
  runReportScheduleNow: (id: string) => request<any>(`/report-schedules/${id}/run-now`, { method: "POST" }),

  // Analytics & Performance Optimization (batch 8)
  runBaseline: (machineId: string, data: { kpi_code: string; period_preset: string; method?: string }) =>
    request<any>(`/analytics/machines/${machineId}/baseline`, { method: "POST", body: JSON.stringify(data) }),
  runChange: (machineId: string, data: { kpi_code: string; period_preset: string }) =>
    request<any>(`/analytics/machines/${machineId}/change`, { method: "POST", body: JSON.stringify(data) }),
  runDeviation: (machineId: string, data: { kpi_code: string; period_preset: string; baseline_period_preset?: string }) =>
    request<any>(`/analytics/machines/${machineId}/deviation`, { method: "POST", body: JSON.stringify(data) }),
  // target_value is now optional (batch 9): when omitted, the backend
  // auto-resolves a configured performance target; an explicit value here
  // always still wins.
  runGap: (machineId: string, data: { kpi_code: string; period_preset: string; target_value?: number }) =>
    request<any>(`/analytics/machines/${machineId}/gap`, { method: "POST", body: JSON.stringify(data) }),
  runTrend: (machineId: string, data: { kpi_code: string; period_preset: string }) =>
    request<any>(`/analytics/machines/${machineId}/trend`, { method: "POST", body: JSON.stringify(data) }),
  runDegradation: (machineId: string, data: { kpi_code: string; period_preset: string }) =>
    request<any>(`/analytics/machines/${machineId}/degradation`, { method: "POST", body: JSON.stringify(data) }),
  runBenchmark: (machineId: string, data: { kpi_code: string; period_preset: string }) =>
    request<any>(`/analytics/machines/${machineId}/benchmark`, { method: "POST", body: JSON.stringify(data) }),
  listAnalyticsResults: (machineId: string, resultType?: string) =>
    request<any[]>(`/analytics/machines/${machineId}/results${resultType ? `?result_type=${resultType}` : ""}`),

  listOpportunityRules: () => request<any[]>("/analytics/opportunity-rules"),
  createOpportunityRule: (data: {
    rule_code: string; rule_name: string; description?: string; kpi_code: string; direction: string; threshold_value: number; min_effect_pct?: number; organization_id?: string;
  }) => request<any>("/analytics/opportunity-rules", { method: "POST", body: JSON.stringify(data) }),
  updateOpportunityRule: (id: string, data: { rule_name?: string; description?: string; kpi_code?: string; direction?: string; threshold_value?: number; min_effect_pct?: number }) =>
    request<any>(`/analytics/opportunity-rules/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  setOpportunityRuleEnabled: (id: string, enabled: boolean) =>
    request<any>(`/analytics/opportunity-rules/${id}/enabled`, { method: "POST", body: JSON.stringify({ enabled }) }),

  listOpportunities: (machineId: string) => request<any[]>(`/analytics/machines/${machineId}/opportunities`),
  detectOpportunities: (machineId: string) => request<any>(`/analytics/machines/${machineId}/opportunities/detect`, { method: "POST" }),
  dismissOpportunity: (id: string, reason?: string) => request<any>(`/analytics/opportunities/${id}/dismiss`, { method: "POST", body: JSON.stringify({ reason }) }),

  listSavingsRecords: (machineId: string) => request<any[]>(`/analytics/machines/${machineId}/savings`),
  createSavingsRecord: (machineId: string, data: { opportunity_id?: string; kpi_code: string; tier: string; estimated_value: number; unit: string; period_preset: string }) =>
    request<any>(`/analytics/machines/${machineId}/savings`, { method: "POST", body: JSON.stringify(data) }),
  verifySavingsRecord: (id: string, evidence: string) => request<any>(`/analytics/savings/${id}/verify`, { method: "POST", body: JSON.stringify({ evidence }) }),

  listRecommendations: (machineId: string) => request<any[]>(`/analytics/machines/${machineId}/recommendations`),
  createRecommendation: (machineId: string, data: { opportunity_id?: string; title: string; description: string; estimated_impact?: Record<string, unknown> }) =>
    request<any>(`/analytics/machines/${machineId}/recommendations`, { method: "POST", body: JSON.stringify(data) }),
  approveAnalyticsRecommendation: (id: string) => request<any>(`/analytics/recommendations/${id}/approve`, { method: "POST" }),
  rejectAnalyticsRecommendation: (id: string, reason: string) => request<any>(`/analytics/recommendations/${id}/reject`, { method: "POST", body: JSON.stringify({ reason }) }),

  listScenarios: (machineId: string) => request<any[]>(`/analytics/machines/${machineId}/what-if`),
  runWhatIf: (machineId: string, data: { kpi_code: string; overrides: Record<string, number> }) =>
    request<any>(`/analytics/machines/${machineId}/what-if`, { method: "POST", body: JSON.stringify(data) }),

  // Targets & KPI Performance Status (batch 9)
  listTargets: (definitionCode?: string) => request<any[]>(`/targets${definitionCode ? `?definition_code=${definitionCode}` : ""}`),
  createTarget: (data: {
    scope_type: string; machine_id?: string; site_id?: string; machine_type_id?: string; organization_id?: string;
    definition_code: string; target_value: number; unit_label?: string; direction: string;
    excellent_deviation_pct: number; warning_deviation_pct: number; critical_deviation_pct: number;
    effective_from: string; source?: string;
  }) => request<any>("/targets", { method: "POST", body: JSON.stringify(data) }),
  updateTarget: (id: string, data: {
    target_value?: number; unit_label?: string; direction?: string;
    excellent_deviation_pct?: number; warning_deviation_pct?: number; critical_deviation_pct?: number;
    effective_from?: string; source?: string;
  }) => request<any>(`/targets/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteTarget: (id: string) => request<void>(`/targets/${id}`, { method: "DELETE" }),
  resolveTarget: (machineId: string, definitionCode: string, asOf?: string) =>
    request<any>(`/targets/resolve?machine_id=${machineId}&definition_code=${definitionCode}${asOf ? `&as_of=${asOf}` : ""}`),
  getKpiStatus: (machineId: string, definitionCode: string, periodPreset: string) =>
    request<any>(`/targets/status?machine_id=${machineId}&definition_code=${definitionCode}&period_preset=${periodPreset}`),

  listBaselines: (machineId: string, definitionCode?: string) =>
    request<any[]>(`/baselines?machine_id=${machineId}${definitionCode ? `&definition_code=${definitionCode}` : ""}`),
  createBaseline: (data: {
    machine_id: string; definition_code: string; baseline_value: number; unit_label?: string;
    period_start: string; period_end: string; method?: string; sample_count: number;
  }) => request<any>("/baselines", { method: "POST", body: JSON.stringify(data) }),
  suggestBaseline: (data: { machine_id: string; definition_code: string; period_preset: string; unit_label?: string }) =>
    request<any>("/baselines/suggest", { method: "POST", body: JSON.stringify(data) }),

  uploadBoilerDaily: async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    const token = getToken();
    const res = await fetch(`${BASE}/imports/boiler-daily?calculate_after_import=true`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body?.error?.message || res.statusText);
    return body;
  },

  // Historian & Data Quality (batch 11)
  listHistorianMeasurements: (params: { machine_id?: string; parameter_definition_id?: string; quality_status?: string; from?: string; to?: string; limit?: number } = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== "") q.set(k, String(v)); });
    const qs = q.toString();
    return request<any[]>(`/historian/measurements${qs ? `?${qs}` : ""}`);
  },
  createHistorianMeasurement: (data: { machine_id: string; parameter_definition_id: string; data_tag_id?: string; recorded_at: string; raw_value?: number; raw_unit_id?: string }) =>
    request<any>("/historian/measurements", { method: "POST", body: JSON.stringify(data) }),
  syncHistorianMeasurements: (machine_id?: string) =>
    request<{ synced: number }>("/historian/sync", { method: "POST", body: JSON.stringify(machine_id ? { machine_id } : {}) }),

  listDataQualityRules: () => request<any[]>("/data-quality/rules"),
  createDataQualityRule: (data: { organization_id?: string; machine_type_id?: string; parameter_definition_id?: string; check_type: string; threshold_value?: number; is_active?: boolean }) =>
    request<any>("/data-quality/rules", { method: "POST", body: JSON.stringify(data) }),
  updateDataQualityRule: (id: string, data: { threshold_value?: number; is_active?: boolean }) =>
    request<any>(`/data-quality/rules/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  runDataQualityChecks: (data: { machine_id?: string; parameter_definition_id?: string; limit?: number } = {}) =>
    request<{ checked: number; valid: number; warning: number; invalid: number }>("/data-quality/run-checks", { method: "POST", body: JSON.stringify(data) }),

  listDataQualityScores: (machine_id: string) => request<any[]>(`/data-quality/scores?machine_id=${machine_id}`),
  computeDataQualityScore: (data: { machine_id: string; period_start: string; period_end: string }) =>
    request<any>("/data-quality/scores/compute", { method: "POST", body: JSON.stringify(data) }),

  listHistorianAggregates: (params: { machine_id: string; parameter_definition_id?: string; bucket_size?: string; method?: string }) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== "") q.set(k, String(v)); });
    return request<any[]>(`/historian/aggregates?${q.toString()}`);
  },
  computeHistorianAggregates: (data: { machine_id: string; parameter_definition_id: string; bucket_size: string; method: string; from: string; to: string }) =>
    request<{ buckets_computed: number }>("/historian/aggregates/compute", { method: "POST", body: JSON.stringify(data) }),

  getCommandCenterSummary: () => request<any>("/command-center/summary"),
  listMachineHealth: (machine_id?: string) => request<any[]>(`/command-center/health${machine_id ? `?machine_id=${machine_id}` : ""}`),
  getHealthWeights: () => request<{ organization_id: string | null; weights: Record<string, number> }>("/command-center/health-weights"),
  setHealthWeights: (weights: Record<string, number>) =>
    request<{ organization_id: string | null; weights: Record<string, number> }>("/command-center/health-weights", { method: "PUT", body: JSON.stringify({ weights }) }),

  listOperationalIssues: (params: { machine_id?: string; status?: string; severity?: string; priority_band?: string } = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== "") q.set(k, String(v)); });
    const qs = q.toString();
    return request<any[]>(`/command-center/issues${qs ? `?${qs}` : ""}`);
  },
  createOperationalIssue: (data: { machine_id: string; title: string; description?: string; severity: string }) =>
    request<any>("/command-center/issues", { method: "POST", body: JSON.stringify(data) }),
  syncOperationalIssues: (machine_id?: string) =>
    request<{ opened: number }>("/command-center/issues/sync", { method: "POST", body: JSON.stringify(machine_id ? { machine_id } : {}) }),
  getOperationalIssue: (id: string) => request<any>(`/command-center/issues/${id}`),
  transitionOperationalIssue: (id: string, to_status: string, note?: string) =>
    request<any>(`/command-center/issues/${id}/status`, { method: "POST", body: JSON.stringify({ to_status, note }) }),
  prioritizeOperationalIssue: (id: string) => request<any>(`/command-center/issues/${id}/prioritize`, { method: "POST" }),
  runPriorityEngine: (machine_id?: string) =>
    request<{ processed: number }>("/command-center/priority/run", { method: "POST", body: JSON.stringify(machine_id ? { machine_id } : {}) }),

  listDecisionCases: (params: { machine_id?: string; status?: string; operational_issue_id?: string } = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== "") q.set(k, String(v)); });
    const qs = q.toString();
    return request<any[]>(`/decision-cases${qs ? `?${qs}` : ""}`);
  },
  createDecisionCase: (data: { machine_id?: string; operational_issue_id?: string; title: string; description?: string }) =>
    request<any>("/decision-cases", { method: "POST", body: JSON.stringify(data) }),
  getDecisionCase: (id: string) => request<any>(`/decision-cases/${id}`),
  updateDecisionCase: (id: string, data: { title?: string; description?: string | null }) =>
    request<any>(`/decision-cases/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  addDecisionEvidence: (id: string, data: { evidence_type: string; source_id?: string; summary: string }) =>
    request<any>(`/decision-cases/${id}/evidence`, { method: "POST", body: JSON.stringify(data) }),
  addDecisionOption: (id: string, data: { title: string; description?: string; action_type: string; estimated_cost?: number; estimated_duration_hours?: number; pros?: string[]; cons?: string[] }) =>
    request<any>(`/decision-cases/${id}/options`, { method: "POST", body: JSON.stringify(data) }),
  updateDecisionOption: (id: string, optionId: string, data: Record<string, unknown>) =>
    request<any>(`/decision-cases/${id}/options/${optionId}`, { method: "PATCH", body: JSON.stringify(data) }),
  simulateDecisionOption: (id: string, optionId: string, data: { kpi_code: string; overrides?: Record<string, number>; is_estimate_only?: boolean; baseline_value?: number; hypothetical_value?: number; notes?: string }) =>
    request<any>(`/decision-cases/${id}/options/${optionId}/simulate`, { method: "POST", body: JSON.stringify(data) }),
  getDecisionTradeoff: (id: string) => request<any[]>(`/decision-cases/${id}/tradeoff`),
  getDecisionRecommendations: (id: string) => request<any[]>(`/decision-cases/${id}/recommendations`),
  submitDecisionCase: (id: string) => request<any>(`/decision-cases/${id}/submit`, { method: "POST" }),
  decideDecisionCase: (id: string, data: { action: string; selected_option_id?: string; superseded_by_case_id?: string; notes?: string }) =>
    request<any>(`/decision-cases/${id}/decide`, { method: "POST", body: JSON.stringify(data) }),
  getDecisionTimeline: (id: string) => request<{ status_history: any[]; approvals: any[] }>(`/decision-cases/${id}/timeline`),
  createDecisionAction: (id: string, notes?: string) =>
    request<any>(`/decision-cases/${id}/actions`, { method: "POST", body: JSON.stringify(notes ? { notes } : {}) }),
  updateDecisionActionStatus: (id: string, actionId: string, status: string) =>
    request<any>(`/decision-cases/${id}/actions/${actionId}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
  closeDecisionCase: (id: string) => request<any>(`/decision-cases/${id}/close`, { method: "POST" }),

  verifyDecisionCase: (id: string, data: { kpi_code?: string; direction?: "HIGHER_IS_BETTER" | "LOWER_IS_BETTER" } = {}) =>
    request<{ verification: any; effectiveness: any }>(`/decision-cases/${id}/verify`, { method: "POST", body: JSON.stringify(data) }),
  getDecisionVerification: (id: string) => request<any>(`/decision-cases/${id}/verification`),
  getDecisionEffectiveness: (id: string) => request<any>(`/decision-cases/${id}/effectiveness`),
  listDecisionFeedback: (id: string) => request<any[]>(`/decision-cases/${id}/feedback`),
  addDecisionFeedback: (id: string, data: { feedback_text: string; usefulness_rating?: number }) =>
    request<any>(`/decision-cases/${id}/feedback`, { method: "POST", body: JSON.stringify(data) }),

  listEscalationRules: () => request<any[]>("/command-center/escalation-rules"),
  createEscalationRule: (data: { trigger_type: string; threshold_hours: number; description?: string }) =>
    request<any>("/command-center/escalation-rules", { method: "POST", body: JSON.stringify(data) }),
  updateEscalationRule: (id: string, data: { threshold_hours?: number; is_active?: boolean; description?: string | null }) =>
    request<any>(`/command-center/escalation-rules/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  listEscalationEvents: (includeResolved = false) => request<any[]>(`/command-center/escalations${includeResolved ? "?include_resolved=true" : ""}`),
  runEscalationEvaluation: () => request<{ new_events: number }>("/command-center/escalations/run", { method: "POST" }),
  resolveEscalationEvent: (id: string, resolution_note?: string) =>
    request<any>(`/command-center/escalations/${id}/resolve`, { method: "POST", body: JSON.stringify(resolution_note ? { resolution_note } : {}) }),

  listNotifications: (unreadOnly = false) => request<any[]>(`/command-center/notifications${unreadOnly ? "?unread_only=true" : ""}`),
  markNotificationRead: (id: string) => request<any>(`/command-center/notifications/${id}/read`, { method: "POST" }),

  listOperationalInsights: () => request<any[]>("/command-center/insights"),
  runInsightGeneration: () => request<{ new_insights: number }>("/command-center/insights/run", { method: "POST" }),

  listDecisionKnowledge: () => request<any[]>("/command-center/knowledge"),

  // Fuel & Energy Pricing + Emission Factor Administration (batch 14)
  listFuelPrices: (fuelTypeId: string) => request<any[]>(`/fuel-types/${fuelTypeId}/prices`),
  createFuelPrice: (fuelTypeId: string, data: { price: number; currency: string; unit: string; source: string; effective_date: string }) =>
    request<any>(`/fuel-types/${fuelTypeId}/prices`, { method: "POST", body: JSON.stringify(data) }),

  listEnergyPrices: () => request<any[]>("/energy-prices"),
  createEnergyPrice: (data: { price: number; currency: string; unit: string; source: string; effective_date: string }) =>
    request<any>("/energy-prices", { method: "POST", body: JSON.stringify(data) }),

  listGwpFactors: () => request<any[]>("/gwp-factors"),

  listEmissionFactors: () => request<any[]>("/emission-factors"),
  createEmissionFactor: (data: {
    fuel_type_id: string;
    fuel_name?: string;
    co2_kg_per_gj: number;
    ch4_kg_per_gj: number;
    n2o_kg_per_gj: number;
    gwp_ch4: number;
    gwp_n2o: number;
  }) => request<any>("/emission-factors", { method: "POST", body: JSON.stringify(data) }),
  updateEmissionFactor: (id: string, data: Partial<{ fuel_name: string; co2_kg_per_gj: number; ch4_kg_per_gj: number; n2o_kg_per_gj: number; gwp_ch4: number; gwp_n2o: number; is_active: boolean }>) =>
    request<any>(`/emission-factors/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
};
