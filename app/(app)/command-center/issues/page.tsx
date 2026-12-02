"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
const STATUSES = ["OPEN", "ACKNOWLEDGED", "INVESTIGATING", "ACTION_PLANNED", "IN_PROGRESS", "RESOLVED", "CLOSED", "REOPENED", "DISMISSED"];

// Mirrors lib/server/command-center-helpers.ts's own ISSUE_TRANSITIONS --
// duplicated here only as the set of button labels to offer; the server
// is the one place that actually enforces which transition is legal.
const ISSUE_TRANSITIONS: Record<string, string[]> = {
  OPEN: ["ACKNOWLEDGED", "DISMISSED"],
  ACKNOWLEDGED: ["INVESTIGATING", "DISMISSED"],
  INVESTIGATING: ["ACTION_PLANNED", "RESOLVED", "DISMISSED"],
  ACTION_PLANNED: ["IN_PROGRESS", "DISMISSED"],
  IN_PROGRESS: ["RESOLVED"],
  RESOLVED: ["CLOSED", "REOPENED"],
  CLOSED: ["REOPENED"],
  REOPENED: ["ACKNOWLEDGED", "INVESTIGATING"],
  DISMISSED: ["REOPENED"],
};

const inputStyle = { padding: 6, border: "1px solid #cbd5e1", borderRadius: 6 } as const;
const btnStyle = { padding: "6px 10px", background: "#1e293b", color: "#fff", border: "none", borderRadius: 6, fontSize: 12, cursor: "pointer" } as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "#fff", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px rgba(0,0,0,0.1)", marginBottom: 20 }}>
      <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>{title}</h2>
      {children}
    </div>
  );
}

function SeverityBadge({ severity }: { severity: string }) {
  const map: Record<string, { bg: string; color: string }> = {
    LOW: { bg: "#f1f5f9", color: "#475569" },
    MEDIUM: { bg: "#eff6ff", color: "#1d4ed8" },
    HIGH: { bg: "#fffbeb", color: "#92400e" },
    CRITICAL: { bg: "#fef2f2", color: "#b91c1c" },
  };
  const c = map[severity] ?? map.MEDIUM;
  return <span style={{ fontSize: 11, padding: "2px 6px", borderRadius: 999, background: c.bg, color: c.color }}>{severity}</span>;
}

function PriorityBadge({ band }: { band: string | null }) {
  if (!band) return <span style={{ color: "#94a3b8", fontSize: 11 }}>not prioritized</span>;
  const map: Record<string, string> = { P1_CRITICAL: "#b91c1c", P2_HIGH: "#c2410c", P3_MEDIUM: "#92400e", P4_LOW: "#1d4ed8", P5_MONITOR: "#475569" };
  return <span style={{ fontSize: 11, fontWeight: 700, color: map[band] ?? "#475569" }}>{band}</span>;
}

export default function OperationalIssuesPage() {
  const [machines, setMachines] = useState<any[]>([]);
  const [issues, setIssues] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [machineFilter, setMachineFilter] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [newMachine, setNewMachine] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newSeverity, setNewSeverity] = useState("MEDIUM");
  const [newDescription, setNewDescription] = useState("");

  const [detail, setDetail] = useState<any>(null);
  const [note, setNote] = useState("");

  function loadIssues() {
    api.listOperationalIssues({ status: statusFilter || undefined, machine_id: machineFilter || undefined }).then(setIssues).catch((e) => setError(e.message));
  }

  useEffect(() => {
    api.listMachines().then(setMachines);
  }, []);

  useEffect(loadIssues, [statusFilter, machineFilter]);

  async function createIssue() {
    setError(null);
    try {
      await api.createOperationalIssue({ machine_id: newMachine, title: newTitle, description: newDescription || undefined, severity: newSeverity });
      setNewTitle(""); setNewDescription("");
      loadIssues();
    } catch (e: any) { setError(e.message); }
  }

  async function openDetail(id: string) {
    setError(null);
    try {
      const d = await api.getOperationalIssue(id);
      setDetail(d);
    } catch (e: any) { setError(e.message); }
  }

  async function transition(toStatus: string) {
    if (!detail) return;
    setError(null);
    try {
      await api.transitionOperationalIssue(detail.id, toStatus, note || undefined);
      setNote("");
      const d = await api.getOperationalIssue(detail.id);
      setDetail(d);
      loadIssues();
    } catch (e: any) { setError(e.message); }
  }

  async function prioritize() {
    if (!detail) return;
    setError(null);
    try {
      await api.prioritizeOperationalIssue(detail.id);
      const d = await api.getOperationalIssue(detail.id);
      setDetail(d);
      loadIssues();
    } catch (e: any) { setError(e.message); }
  }

  const machineLabel = (id: string) => { const m = machines.find((x) => x.id === id); return m ? `${m.code} -- ${m.name}` : id.slice(0, 8); };

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Operational Issues</h1>
      <p style={{ color: "#64748b", fontSize: 13, marginBottom: 16 }}>
        9 statuses instead of the original&apos;s 13 (see the Command Center page for the full disclosure). Status
        history is append-only. Correlations are computed fresh every time you open an issue and are always hedged
        language (&ldquo;may be related&rdquo;) -- never an unhedged causal claim.
      </p>
      {error && <div style={{ color: "#dc2626", marginBottom: 12, fontSize: 13 }}>{error}</div>}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        <Section title="Open a manual issue">
          <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
            <select value={newMachine} onChange={(e) => setNewMachine(e.target.value)} style={{ ...inputStyle, width: 200 }}>
              <option value="">-- machine --</option>
              {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
            </select>
            <select value={newSeverity} onChange={(e) => setNewSeverity(e.target.value)} style={inputStyle}>
              {SEVERITIES.map((s) => (<option key={s} value={s}>{s}</option>))}
            </select>
          </div>
          <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Title" style={{ ...inputStyle, width: "100%", marginBottom: 8 }} />
          <textarea value={newDescription} onChange={(e) => setNewDescription(e.target.value)} placeholder="Description (optional)" style={{ ...inputStyle, width: "100%", marginBottom: 8, minHeight: 50 }} />
          <button onClick={createIssue} style={btnStyle} disabled={!newMachine || !newTitle}>Open issue</button>
        </Section>

        <Section title="Filters">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <select value={machineFilter} onChange={(e) => setMachineFilter(e.target.value)} style={{ ...inputStyle, width: 200 }}>
              <option value="">-- all machines --</option>
              {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={inputStyle}>
              <option value="">-- all statuses --</option>
              {STATUSES.map((s) => (<option key={s} value={s}>{s}</option>))}
            </select>
          </div>
        </Section>
      </div>

      <Section title="Issues">
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", color: "#64748b" }}>
              <th style={{ padding: "4px 0" }}>Title</th>
              <th>Machine</th>
              <th>Severity</th>
              <th>Status</th>
              <th>Priority</th>
              <th>Opened</th>
            </tr>
          </thead>
          <tbody>
            {issues.map((i) => (
              <tr key={i.id} style={{ borderTop: "1px solid #f1f5f9", cursor: "pointer" }} onClick={() => openDetail(i.id)}>
                <td style={{ padding: "6px 0" }}>{i.title}</td>
                <td style={{ color: "#94a3b8" }}>{machineLabel(i.machine_id)}</td>
                <td><SeverityBadge severity={i.severity} /></td>
                <td>{i.status}</td>
                <td><PriorityBadge band={i.priority_band} /></td>
                <td style={{ color: "#94a3b8" }}>{new Date(i.opened_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {issues.length === 0 && <p style={{ color: "#94a3b8", fontSize: 13, marginTop: 8 }}>No issues match these filters. Try &ldquo;Sync issues&rdquo; on the Command Center page.</p>}
      </Section>

      {detail && (
        <Section title={`Issue: ${detail.title}`}>
          <p style={{ fontSize: 13, color: "#475569", marginBottom: 8 }}>{detail.description ?? "No description."}</p>
          <div style={{ display: "flex", gap: 16, fontSize: 12, color: "#64748b", marginBottom: 12 }}>
            <span>Status: <strong>{detail.status}</strong></span>
            <span>Severity: <SeverityBadge severity={detail.severity} /></span>
            <span>Priority: <PriorityBadge band={detail.priority_band} /> {detail.priority_score !== null && `(score ${detail.priority_score}, confidence ${detail.priority_confidence}%)`}</span>
            <span>Source: {detail.source_type}</span>
          </div>

          <div style={{ display: "flex", gap: 6, marginBottom: 16, flexWrap: "wrap", alignItems: "center" }}>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" style={{ ...inputStyle, width: 220 }} />
            {(ISSUE_TRANSITIONS[detail.status] ?? []).map((s) => (
              <button key={s} onClick={() => transition(s)} style={btnStyle}>-&gt; {s}</button>
            ))}
            <button onClick={prioritize} style={{ ...btnStyle, background: "#fff", color: "#1e293b", border: "1px solid #cbd5e1" }}>Re-run priority</button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
            <div>
              <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Status history</h3>
              {detail.status_history.map((h: any) => (
                <div key={h.id} style={{ fontSize: 12, color: "#475569", borderBottom: "1px solid #f1f5f9", padding: "4px 0" }}>
                  {h.from_status ?? "(created)"} -&gt; <strong>{h.to_status}</strong> -- {new Date(h.changed_at).toLocaleString()}
                  {h.note && <div style={{ color: "#94a3b8" }}>{h.note}</div>}
                </div>
              ))}
            </div>
            <div>
              <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Correlations (computed fresh, hedged language only)</h3>
              {detail.correlations.length === 0 && <p style={{ color: "#94a3b8", fontSize: 12 }}>No correlated issues found.</p>}
              {detail.correlations.map((c: any, idx: number) => (
                <div key={idx} style={{ fontSize: 12, color: "#475569", borderBottom: "1px solid #f1f5f9", padding: "4px 0" }}>
                  <span style={{ color: "#94a3b8" }}>[{c.correlation_type} -- {c.confidence_band}]</span> {c.narrative}
                </div>
              ))}
            </div>
          </div>
        </Section>
      )}
    </div>
  );
}
