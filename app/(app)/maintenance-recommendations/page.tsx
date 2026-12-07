"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const URGENCIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

const nextAction: Record<string, string> = {
  PROPOSED: "Review",
  REVIEWED: "Approve",
};

export default function MaintenanceRecommendationsPage() {
  const [machines, setMachines] = useState<any[]>([]);
  const [recs, setRecs] = useState<any[]>([]);
  const [machineId, setMachineId] = useState("");
  const [recommendedAction, setRecommendedAction] = useState("");
  const [urgency, setUrgency] = useState("MEDIUM");
  const [error, setError] = useState<string | null>(null);

  function load() {
    api.listMaintenanceRecommendations().then(setRecs).catch((e) => setError(e.message));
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

  async function createRec() {
    setError(null);
    try {
      await api.createMaintenanceRecommendation({ machine_id: machineId, recommended_action: recommendedAction, urgency });
      setRecommendedAction("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function advance(r: any) {
    if (r.status === "PROPOSED") await api.reviewRecommendation(r.id);
    else if (r.status === "REVIEWED") await api.approveRecommendation(r.id);
    load();
  }

  async function reject(r: any) {
    const reason = window.prompt("Rejection reason:");
    if (!reason) return;
    await api.rejectRecommendation(r.id, reason);
    load();
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Maintenance Recommendations</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        In the original platform, recommendations are only ever produced by an automatic condition-assessment
        scoring engine, which is out of scope here. This ported version lets an engineer log one by hand so the
        review -&gt; approve workflow stays testable end to end; approving creates a real maintenance request.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 24 }}>
        <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New recommendation</h2>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Machine</label>
          <select value={machineId} onChange={(e) => setMachineId(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Recommended action</label>
          <textarea value={recommendedAction} onChange={(e) => setRecommendedAction(e.target.value)} rows={3}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Urgency</label>
          <select value={urgency} onChange={(e) => setUrgency(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {URGENCIES.map((u) => (<option key={u} value={u}>{u}</option>))}
          </select>
          <button onClick={createRec} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Create recommendation
          </button>
          {error && <div style={{ color: "var(--error)", marginTop: 8, fontSize: 13 }}>{error}</div>}
        </div>

        <div style={{ background: "var(--surface)", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px var(--shadow)", height: "fit-content" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
                <th style={{ padding: 12, fontSize: 13 }}>Machine</th>
                <th style={{ padding: 12, fontSize: 13 }}>Recommended action</th>
                <th style={{ padding: 12, fontSize: 13 }}>Urgency</th>
                <th style={{ padding: 12, fontSize: 13 }}>Status</th>
                <th style={{ padding: 12, fontSize: 13 }}></th>
              </tr>
            </thead>
            <tbody>
              {recs.map((r) => (
                <tr key={r.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: 12, fontSize: 13 }}>{machineLabel(r.machine_id)}</td>
                  <td style={{ padding: 12, fontSize: 13 }}>{r.recommended_action}</td>
                  <td style={{ padding: 12, fontSize: 13 }}>{r.urgency}</td>
                  <td style={{ padding: 12 }}>
                    <span style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, background: "var(--info-bg)", color: "var(--info)" }}>{r.status}</span>
                  </td>
                  <td style={{ padding: 12, whiteSpace: "nowrap" }}>
                    {nextAction[r.status] && (
                      <button onClick={() => advance(r)} style={{ background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12, marginRight: 6 }}>
                        {nextAction[r.status]}
                      </button>
                    )}
                    {(r.status === "PROPOSED" || r.status === "REVIEWED") && (
                      <button onClick={() => reject(r)} style={{ background: "none", border: "1px solid var(--error)", color: "var(--error)", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}>
                        Reject
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {recs.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13, padding: 12 }}>No recommendations yet.</p>}
        </div>
      </div>
    </div>
  );
}
