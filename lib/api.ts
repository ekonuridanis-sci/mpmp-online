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
    request<{ access_token: string; user: any }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  me: () => request<any>("/auth/me"),
  dashboardSummary: () => request<any>("/dashboard/summary"),
  energySummary: () => request<any>("/energy/summary"),
  emissionsSummary: () => request<any>("/emissions/summary"),
  listMachines: () => request<any[]>("/machines"),
  getMachine: (id: string) => request<any>(`/machines/${id}`),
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
};
