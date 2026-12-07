"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function MaintenancePage() {
  const [machines, setMachines] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [workOrders, setWorkOrders] = useState<any[]>([]);
  const [machineId, setMachineId] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function load() {
    api.listMaintenanceRequests().then(setRequests);
    api.listWorkOrders().then(setWorkOrders);
  }

  useEffect(() => {
    api.listMachines().then((ms) => {
      setMachines(ms);
      if (ms.length) setMachineId(ms[0].id);
    });
    load();
  }, []);

  async function submitRequest() {
    setError(null);
    setMessage(null);
    try {
      await api.createMaintenanceRequest({ machine_id: machineId, problem_description: description, severity: "MEDIUM", source_type: "MANUAL" });
      setDescription("");
      setMessage("Maintenance request submitted.");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function approveAndConvert(id: string, title: string) {
    await api.approveMaintenanceRequest(id);
    await api.convertToWorkOrder(id, title);
    load();
  }

  async function advance(wo: any) {
    if (wo.status === "DRAFT") await api.scheduleWorkOrder(wo.id, new Date().toISOString().slice(0, 10));
    else if (wo.status === "SCHEDULED") await api.startWorkOrder(wo.id);
    else if (wo.status === "IN_PROGRESS") await api.completeWorkOrder(wo.id, "Completed via trial walkthrough");
    else if (wo.status === "COMPLETED") await api.closeWorkOrder(wo.id);
    load();
  }

  const nextAction: Record<string, string> = {
    DRAFT: "Schedule", SCHEDULED: "Start", IN_PROGRESS: "Complete", COMPLETED: "Close",
  };

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 20 }}>Maintenance</h1>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New maintenance request</h2>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Machine</label>
          <select value={machineId} onChange={(e) => setMachineId(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {machines.map((m) => (
              <option key={m.id} value={m.id}>{m.code} -- {m.name}</option>
            ))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Problem description</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <button onClick={submitRequest} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Submit request
          </button>
          {message && <div style={{ color: "var(--success)", marginTop: 8, fontSize: 13 }}>{message}</div>}
          {error && <div style={{ color: "var(--error)", marginTop: 8, fontSize: 13 }}>{error}</div>}

          <h3 style={{ fontSize: 14, fontWeight: 700, marginTop: 20, marginBottom: 8 }}>Requests</h3>
          {requests.map((r) => (
            <div key={r.id} style={{ borderBottom: "1px solid var(--border)", padding: "8px 0", fontSize: 13 }}>
              <div>{r.problem_description}</div>
              <div style={{ color: "var(--text-muted)" }}>{r.status} · {r.severity}</div>
              {r.status === "SUBMITTED" && (
                <button onClick={() => approveAndConvert(r.id, r.problem_description.slice(0, 60))} style={{ marginTop: 4, background: "none", border: "1px solid var(--border)", borderRadius: 4, padding: "3px 8px", cursor: "pointer", fontSize: 12 }}>
                  Approve &amp; create work order
                </button>
              )}
            </div>
          ))}
        </div>

        <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Work orders</h2>
          {workOrders.map((w) => (
            <div key={w.id} style={{ borderBottom: "1px solid var(--border)", padding: "8px 0", fontSize: 13, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ fontWeight: 600 }}>{w.title}</div>
                <div style={{ color: "var(--text-muted)" }}>{w.maintenance_type} · {w.priority} · {w.status}</div>
              </div>
              {nextAction[w.status] && (
                <button onClick={() => advance(w)} style={{ background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}>
                  {nextAction[w.status]}
                </button>
              )}
            </div>
          ))}
          {workOrders.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No work orders yet.</p>}
        </div>
      </div>
    </div>
  );
}
