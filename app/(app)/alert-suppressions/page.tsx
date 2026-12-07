"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const REASONS = ["MAINTENANCE", "KNOWN_ISSUE", "CALIBRATION", "OTHER"];
const SCOPES = ["MACHINE", "ORGANIZATION"];

export default function AlertSuppressionsPage() {
  const [machines, setMachines] = useState<any[]>([]);
  const [suppressions, setSuppressions] = useState<any[]>([]);
  const [scope, setScope] = useState("MACHINE");
  const [machineId, setMachineId] = useState("");
  const [reason, setReason] = useState("MAINTENANCE");
  const [notes, setNotes] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [error, setError] = useState<string | null>(null);

  function load() {
    api.listAlertSuppressions().then(setSuppressions).catch((e) => setError(e.message));
  }

  useEffect(() => {
    api.listMachines().then((ms) => {
      setMachines(ms);
      if (ms.length) setMachineId(ms[0].id);
    });
    load();
    setStartsAt(new Date().toISOString().slice(0, 16));
  }, []);

  const machineLabel = (id: string | null) => {
    if (!id) return "-- whole organization --";
    const m = machines.find((m) => m.id === id);
    return m ? `${m.code} -- ${m.name}` : id.slice(0, 8);
  };

  async function create() {
    setError(null);
    try {
      await api.createAlertSuppression({
        scope, machine_id: scope === "MACHINE" ? machineId : undefined, reason, notes: notes || undefined,
        starts_at: new Date(startsAt).toISOString(), ends_at: endsAt ? new Date(endsAt).toISOString() : undefined,
      });
      setNotes(""); setEndsAt("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function endNow(id: string) {
    await api.endAlertSuppression(id);
    load();
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Alert Suppressions</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        Time-boxed windows that record a reasoned pause on alerting for a machine or a whole organization. Starting
        a MACHINE-scoped suppression with reason MAINTENANCE also sets that machine&apos;s status to MAINTENANCE;
        ending one reverts it to ACTIVE. There is no background worker here to end a suppression automatically
        when its end time passes -- use &quot;End now&quot; to close one out and flip the machine status back.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 24 }}>
        <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New suppression</h2>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Scope</label>
          <select value={scope} onChange={(e) => setScope(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {SCOPES.map((s) => (<option key={s} value={s}>{s}</option>))}
          </select>
          {scope === "MACHINE" && (
            <>
              <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Machine</label>
              <select value={machineId} onChange={(e) => setMachineId(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
                {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
              </select>
            </>
          )}
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Reason</label>
          <select value={reason} onChange={(e) => setReason(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {REASONS.map((r) => (<option key={r} value={r}>{r}</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Starts at</label>
          <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Ends at (optional -- open-ended if blank)</label>
          <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Notes</label>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <button onClick={create} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Start suppression
          </button>
          {error && <div style={{ color: "var(--error)", marginTop: 8, fontSize: 13 }}>{error}</div>}
        </div>

        <div style={{ background: "var(--surface)", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px var(--shadow)", height: "fit-content" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
                <th style={{ padding: 12, fontSize: 13 }}>Scope</th>
                <th style={{ padding: 12, fontSize: 13 }}>Reason</th>
                <th style={{ padding: 12, fontSize: 13 }}>Window</th>
                <th style={{ padding: 12, fontSize: 13 }}>Status</th>
                <th style={{ padding: 12, fontSize: 13 }}></th>
              </tr>
            </thead>
            <tbody>
              {suppressions.map((s) => (
                <tr key={s.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: 12, fontSize: 13 }}>{machineLabel(s.machine_id)}</td>
                  <td style={{ padding: 12, fontSize: 13 }}>{s.reason}</td>
                  <td style={{ padding: 12, fontSize: 12, color: "var(--text-muted)" }}>
                    {new Date(s.starts_at).toLocaleString()} &rarr; {s.ends_at ? new Date(s.ends_at).toLocaleString() : "open-ended"}
                  </td>
                  <td style={{ padding: 12 }}>
                    <span style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, background: s.is_active ? "var(--warning-bg)" : "var(--border)", color: s.is_active ? "var(--warning)" : "var(--text-muted)" }}>
                      {s.is_active ? "ACTIVE" : "ENDED"}
                    </span>
                  </td>
                  <td style={{ padding: 12 }}>
                    {s.is_active && (
                      <button onClick={() => endNow(s.id)} style={{ background: "none", border: "1px solid var(--border)", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}>
                        End now
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {suppressions.length === 0 && (
                <tr><td colSpan={5} style={{ padding: 12, color: "var(--text-muted)", fontSize: 13 }}>No suppressions yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
