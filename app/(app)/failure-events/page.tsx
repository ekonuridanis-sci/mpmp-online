"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const SEVERITIES = ["MINOR", "MODERATE", "MAJOR", "CRITICAL"];

export default function FailureEventsPage() {
  const [machines, setMachines] = useState<any[]>([]);
  const [codes, setCodes] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [machineId, setMachineId] = useState("");
  const [failureCodeId, setFailureCodeId] = useState("");
  const [detectedAt, setDetectedAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [severity, setSeverity] = useState("MODERATE");
  const [description, setDescription] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [error, setError] = useState<string | null>(null);

  function load() {
    api.listFailureEvents().then(setEvents).catch((e) => setError(e.message));
    api.listFailureCodes().then((cs) => {
      setCodes(cs);
      if (cs.length) setFailureCodeId(cs[0].id);
    });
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
  const codeLabel = (id: string) => codes.find((c) => c.id === id)?.code ?? id;

  async function logEvent() {
    setError(null);
    try {
      await api.createFailureEvent({
        machine_id: machineId, failure_code_id: failureCodeId,
        detected_at: new Date(detectedAt).toISOString(), severity, description: description || undefined,
      });
      setDescription("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function addCode() {
    setError(null);
    try {
      await api.createFailureCode({ code: newCode, category: newCategory });
      setNewCode(""); setNewCategory("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 20 }}>Failure Events</h1>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 24 }}>
        <div>
          <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", marginBottom: 20 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Log a failure event</h2>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Machine</label>
            <select value={machineId} onChange={(e) => setMachineId(e.target.value)}
              style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
              {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
            </select>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Failure code</label>
            <select value={failureCodeId} onChange={(e) => setFailureCodeId(e.target.value)}
              style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
              {codes.map((c) => (<option key={c.id} value={c.id}>{c.code} ({c.category})</option>))}
            </select>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Detected at</label>
            <input type="datetime-local" value={detectedAt} onChange={(e) => setDetectedAt(e.target.value)}
              style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Severity</label>
            <select value={severity} onChange={(e) => setSeverity(e.target.value)}
              style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
              {SEVERITIES.map((s) => (<option key={s} value={s}>{s}</option>))}
            </select>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Description</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2}
              style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
            <button onClick={logEvent} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
              Log event
            </button>
            {error && <div style={{ color: "var(--error)", marginTop: 8, fontSize: 13 }}>{error}</div>}
          </div>

          <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Failure code catalogue</h2>
            <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              <input value={newCode} onChange={(e) => setNewCode(e.target.value)} placeholder="CODE"
                style={{ flex: 1, padding: 8, border: "1px solid var(--border)", borderRadius: 6 }} />
              <input value={newCategory} onChange={(e) => setNewCategory(e.target.value)} placeholder="Category"
                style={{ flex: 1, padding: 8, border: "1px solid var(--border)", borderRadius: 6 }} />
              <button onClick={addCode} style={{ padding: "8px 12px", background: "var(--surface-active)", color: "var(--text-primary)", border: "none", borderRadius: 6, fontSize: 12 }}>
                Add
              </button>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {codes.map((c) => (
                <span key={c.id} style={{ fontSize: 12, padding: "3px 8px", borderRadius: 999, background: "var(--surface-hover)", color: "var(--text-secondary)" }}>
                  {c.code} <span style={{ color: "var(--text-muted)" }}>· {c.category}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        <div style={{ background: "var(--surface)", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px var(--shadow)", height: "fit-content" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
                <th style={{ padding: 12, fontSize: 13 }}>Machine</th>
                <th style={{ padding: 12, fontSize: 13 }}>Failure code</th>
                <th style={{ padding: 12, fontSize: 13 }}>Detected</th>
                <th style={{ padding: 12, fontSize: 13 }}>Severity</th>
                <th style={{ padding: 12, fontSize: 13 }}>Description</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: 12, fontSize: 13 }}>{machineLabel(e.machine_id)}</td>
                  <td style={{ padding: 12, fontFamily: "monospace", fontSize: 13 }}>{codeLabel(e.failure_code_id)}</td>
                  <td style={{ padding: 12, fontSize: 13, color: "var(--text-muted)" }}>{new Date(e.detected_at).toLocaleString()}</td>
                  <td style={{ padding: 12 }}>
                    <span style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, background: "var(--error-bg)", color: "var(--error)" }}>{e.severity}</span>
                  </td>
                  <td style={{ padding: 12, fontSize: 13, color: "var(--text-muted)" }}>{e.description ?? "--"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {events.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13, padding: 12 }}>No failure events logged yet.</p>}
        </div>
      </div>
    </div>
  );
}
