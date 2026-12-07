"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const TRIGGER_TYPES = ["CASE_STALE", "ACTION_OVERDUE", "HIGH_PRIORITY_ISSUE_NO_CASE", "UNVERIFIED_IMPLEMENTED_CASE"];

const inputStyle = { padding: 6, border: "1px solid var(--border)", borderRadius: 6 } as const;
const btnStyle = { padding: "6px 10px", background: "var(--surface-active)", color: "var(--text-primary)", border: "none", borderRadius: 6, fontSize: 12, cursor: "pointer" } as const;
const ghostBtnStyle = { ...btnStyle, background: "var(--surface)", color: "var(--text-primary)", border: "1px solid var(--border)" };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", marginBottom: 20 }}>
      <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>{title}</h2>
      {children}
    </div>
  );
}

// Escalation Framework: computed-on-read, evaluated on demand (same
// pattern as the Decision Priority Engine's own run button), idempotent
// via a database-level partial unique index -- re-running against
// unchanged state produces 0 new events, never a duplicate.
export default function EscalationsPage() {
  const [rules, setRules] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [includeResolved, setIncludeResolved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const [newTrigger, setNewTrigger] = useState(TRIGGER_TYPES[0]);
  const [newThreshold, setNewThreshold] = useState("48");
  const [newDescription, setNewDescription] = useState("");

  function loadRules() { api.listEscalationRules().then(setRules).catch((e) => setError(e.message)); }
  function loadEvents() { api.listEscalationEvents(includeResolved).then(setEvents).catch((e) => setError(e.message)); }
  useEffect(loadRules, []);
  useEffect(loadEvents, [includeResolved]);

  function flash(msg: string) { setInfo(msg); setError(null); }
  function fail(e: any) { setError(e.message ?? String(e)); setInfo(null); }

  async function createRule() {
    try {
      await api.createEscalationRule({ trigger_type: newTrigger, threshold_hours: Number(newThreshold), description: newDescription || undefined });
      setNewDescription("");
      loadRules();
      flash("Escalation rule created.");
    } catch (e: any) { fail(e); }
  }

  async function toggleRule(id: string, isActive: boolean) {
    try { await api.updateEscalationRule(id, { is_active: !isActive }); loadRules(); } catch (e: any) { fail(e); }
  }

  async function runEvaluation() {
    try {
      const r = await api.runEscalationEvaluation();
      flash(`Evaluation ran: ${r.new_events} new escalation event(s).`);
      loadEvents();
    } catch (e: any) { fail(e); }
  }

  async function resolve(id: string) {
    try { await api.resolveEscalationEvent(id); loadEvents(); } catch (e: any) { fail(e); }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Escalations</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        Escalations only ever surface information for a human to act on -- nothing here executes or dispatches
        anything automatically.
      </p>
      {error && <div style={{ color: "var(--error)", marginBottom: 12, fontSize: 13 }}>{error}</div>}
      {info && <div style={{ color: "var(--success)", marginBottom: 12, fontSize: 13 }}>{info}</div>}

      <Section title="Escalation rules">
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
          <select value={newTrigger} onChange={(e) => setNewTrigger(e.target.value)} style={inputStyle}>
            {TRIGGER_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
          </select>
          <input value={newThreshold} onChange={(e) => setNewThreshold(e.target.value)} type="number" placeholder="Threshold hours" style={{ ...inputStyle, width: 140 }} />
          <input value={newDescription} onChange={(e) => setNewDescription(e.target.value)} placeholder="Description (optional)" style={{ ...inputStyle, flex: 1, minWidth: 160 }} />
          <button onClick={createRule} style={btnStyle} disabled={!newThreshold}>Add rule</button>
        </div>
        {rules.map((r) => (
          <div key={r.id} style={{ fontSize: 12, color: "var(--text-secondary)", borderBottom: "1px solid var(--border)", padding: "6px 0", display: "flex", gap: 8, alignItems: "center" }}>
            <strong>{r.trigger_type}</strong> -- threshold {r.threshold_hours}h -- {r.is_active ? "active" : "inactive"}
            {r.description && <span style={{ color: "var(--text-muted)" }}>({r.description})</span>}
            <button onClick={() => toggleRule(r.id, r.is_active)} style={ghostBtnStyle}>{r.is_active ? "Deactivate" : "Activate"}</button>
          </div>
        ))}
        {rules.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No escalation rules configured yet.</p>}
      </Section>

      <Section title="Escalation events">
        <div style={{ display: "flex", gap: 8, marginBottom: 12, alignItems: "center" }}>
          <button onClick={runEvaluation} style={btnStyle}>Run evaluation now</button>
          <label style={{ fontSize: 12, display: "flex", gap: 4, alignItems: "center" }}>
            <input type="checkbox" checked={includeResolved} onChange={(e) => setIncludeResolved(e.target.checked)} />
            Include resolved
          </label>
        </div>
        {events.map((e) => (
          <div key={e.id} style={{ fontSize: 12, color: "var(--text-secondary)", borderBottom: "1px solid var(--border)", padding: "6px 0" }}>
            <strong>{e.trigger_type}</strong> -- {e.message}
            <div style={{ color: "var(--text-muted)" }}>
              Triggered {new Date(e.triggered_at).toLocaleString()}
              {e.resolved_at ? ` -- resolved ${new Date(e.resolved_at).toLocaleString()}` : (
                <button onClick={() => resolve(e.id)} style={{ ...ghostBtnStyle, marginLeft: 8 }}>Resolve</button>
              )}
            </div>
          </div>
        ))}
        {events.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No escalation events.</p>}
      </Section>
    </div>
  );
}
