"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const MAINTENANCE_TYPES = ["CORRECTIVE", "PREVENTIVE", "PREDICTIVE", "INSPECTION"];
const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

const nextAction: Record<string, string> = {
  DRAFT: "Schedule", SCHEDULED: "Start", IN_PROGRESS: "Complete", COMPLETED: "Close",
};

export default function WorkOrdersPage() {
  const [machines, setMachines] = useState<any[]>([]);
  const [workOrders, setWorkOrders] = useState<any[]>([]);
  const [machineId, setMachineId] = useState("");
  const [title, setTitle] = useState("");
  const [maintenanceType, setMaintenanceType] = useState("CORRECTIVE");
  const [priority, setPriority] = useState("MEDIUM");
  const [error, setError] = useState<string | null>(null);

  function load() {
    api.listWorkOrders().then(setWorkOrders).catch((e) => setError(e.message));
  }

  useEffect(() => {
    api.listMachines().then((ms) => {
      setMachines(ms);
      if (ms.length) setMachineId(ms[0].id);
    });
    load();
  }, []);

  const machineLabel = (id: string) => {
    const m = machines.find((m) => m.id === id);
    return m ? `${m.code} -- ${m.name}` : id;
  };

  async function createWorkOrder() {
    setError(null);
    try {
      await api.createWorkOrder({ machine_id: machineId, title, maintenance_type: maintenanceType, priority });
      setTitle("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function advance(wo: any) {
    if (wo.status === "DRAFT") await api.scheduleWorkOrder(wo.id, new Date().toISOString().slice(0, 10));
    else if (wo.status === "SCHEDULED") await api.startWorkOrder(wo.id);
    else if (wo.status === "IN_PROGRESS") await api.completeWorkOrder(wo.id, "Completed via trial walkthrough");
    else if (wo.status === "COMPLETED") await api.closeWorkOrder(wo.id);
    load();
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 20 }}>Work Orders</h1>
      <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", marginBottom: 20 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New work order</h2>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Machine</label>
            <select value={machineId} onChange={(e) => setMachineId(e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6 }}>
              {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
            </select>
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Title</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6, width: 260 }} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Type</label>
            <select value={maintenanceType} onChange={(e) => setMaintenanceType(e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6 }}>
              {MAINTENANCE_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
            </select>
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Priority</label>
            <select value={priority} onChange={(e) => setPriority(e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6 }}>
              {PRIORITIES.map((p) => (<option key={p} value={p}>{p}</option>))}
            </select>
          </div>
          <button onClick={createWorkOrder} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Create work order
          </button>
        </div>
        {error && <div style={{ color: "var(--error)", marginTop: 8, fontSize: 13 }}>{error}</div>}
      </div>

      <div style={{ background: "var(--surface)", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px var(--shadow)" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
              <th style={{ padding: 12, fontSize: 13 }}>Title</th>
              <th style={{ padding: 12, fontSize: 13 }}>Machine</th>
              <th style={{ padding: 12, fontSize: 13 }}>Type / Priority</th>
              <th style={{ padding: 12, fontSize: 13 }}>Scheduled</th>
              <th style={{ padding: 12, fontSize: 13 }}>Status</th>
              <th style={{ padding: 12, fontSize: 13 }}></th>
            </tr>
          </thead>
          <tbody>
            {workOrders.map((w) => (
              <tr key={w.id} style={{ borderTop: "1px solid var(--border)" }}>
                <td style={{ padding: 12, fontWeight: 600 }}>{w.title}</td>
                <td style={{ padding: 12, fontSize: 13, color: "var(--text-muted)" }}>{machineLabel(w.machine_id)}</td>
                <td style={{ padding: 12, fontSize: 13 }}>{w.maintenance_type} / {w.priority}</td>
                <td style={{ padding: 12, fontSize: 13 }}>{w.scheduled_date ?? "--"}</td>
                <td style={{ padding: 12 }}>
                  <span style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, background: "var(--info-bg)", color: "var(--info)" }}>{w.status}</span>
                </td>
                <td style={{ padding: 12 }}>
                  {nextAction[w.status] && (
                    <button onClick={() => advance(w)} style={{ background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}>
                      {nextAction[w.status]}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {workOrders.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13, padding: 12 }}>No work orders yet.</p>}
      </div>
    </div>
  );
}
