"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const SCOPE_TYPES = ["ORGANIZATION", "MACHINE"];
const PERIOD_PRESETS = ["LAST_7_DAYS", "LAST_30_DAYS", "LAST_90_DAYS", "MONTH_TO_DATE", "QUARTER_TO_DATE", "YEAR_TO_DATE"];
const FREQUENCIES = ["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"];
const FORMATS = ["XLSX", "CSV"];

export default function ReportSchedulesPage() {
  const [schedules, setSchedules] = useState<any[]>([]);
  const [definitions, setDefinitions] = useState<any[]>([]);
  const [machines, setMachines] = useState<any[]>([]);
  const [definitionId, setDefinitionId] = useState("");
  const [name, setName] = useState("");
  const [frequency, setFrequency] = useState(FREQUENCIES[0]);
  const [periodPreset, setPeriodPreset] = useState(PERIOD_PRESETS[1]);
  const [format, setFormat] = useState(FORMATS[0]);
  const [scopeType, setScopeType] = useState(SCOPE_TYPES[0]);
  const [machineId, setMachineId] = useState("");
  const [recipients, setRecipients] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [runningId, setRunningId] = useState<string | null>(null);

  function load() {
    api.listReportSchedules().then(setSchedules).catch((e) => setError(e.message));
  }

  useEffect(() => {
    api.listReportDefinitions().then((ds) => {
      setDefinitions(ds);
      const enabled = ds.filter((d: any) => d.is_enabled);
      if (enabled.length) setDefinitionId(enabled[0].id);
    });
    api.listMachines().then((ms) => {
      setMachines(ms);
      if (ms.length) setMachineId(ms[0].id);
    });
    load();
  }, []);

  async function create() {
    setError(null);
    try {
      await api.createReportSchedule({
        report_definition_id: definitionId,
        name,
        frequency,
        period_preset: periodPreset,
        format,
        scope_type: scopeType,
        machine_id: scopeType === "MACHINE" ? machineId : undefined,
        recipients: recipients.split(",").map((r) => r.trim()).filter(Boolean),
      });
      setName("");
      setRecipients("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function runNow(id: string) {
    setRunningId(id);
    try {
      await api.runReportScheduleNow(id);
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setRunningId(null);
    }
  }

  async function togglePause(s: any) {
    await api.updateReportSchedule(s.id, { status: s.status === "ACTIVE" ? "PAUSED" : "ACTIVE" });
    load();
  }

  async function remove(id: string) {
    await api.deleteReportSchedule(id);
    load();
  }

  const definitionLabel = (id: string) => {
    const d = definitions.find((d) => d.id === id);
    return d ? d.report_name : id.slice(0, 8);
  };

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Report Schedules</h1>
      <p style={{ color: "#64748b", fontSize: 13, marginBottom: 16 }}>
        A schedule records when a report should next be generated and advances that date each time &quot;Run now&quot;
        is used. There is no background worker in this ported platform -- a schedule&apos;s next run date is informational
        until someone (or an external scheduler calling the same endpoint) actually triggers it. Recipients are stored
        for reference only; no email is ever sent, matching this platform&apos;s existing notification-rules page.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.5fr", gap: 24 }}>
        <div style={{ background: "#fff", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px rgba(0,0,0,0.1)", height: "fit-content" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New schedule</h2>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Report definition</label>
          <select value={definitionId} onChange={(e) => setDefinitionId(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }}>
            {definitions.filter((d) => d.is_enabled).map((d) => (<option key={d.id} value={d.id}>{d.report_name} ({d.report_type})</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Frequency</label>
          <select value={frequency} onChange={(e) => setFrequency(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }}>
            {FREQUENCIES.map((f) => (<option key={f} value={f}>{f}</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Period</label>
          <select value={periodPreset} onChange={(e) => setPeriodPreset(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }}>
            {PERIOD_PRESETS.map((p) => (<option key={p} value={p}>{p}</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Format</label>
          <select value={format} onChange={(e) => setFormat(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }}>
            {FORMATS.map((f) => (<option key={f} value={f}>{f}</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Scope</label>
          <select value={scopeType} onChange={(e) => setScopeType(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }}>
            {SCOPE_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
          </select>
          {scopeType === "MACHINE" && (
            <>
              <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Machine</label>
              <select value={machineId} onChange={(e) => setMachineId(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }}>
                {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
              </select>
            </>
          )}
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Recipients (comma-separated, stored only)</label>
          <input value={recipients} onChange={(e) => setRecipients(e.target.value)} placeholder="ops@example.com, manager@example.com" style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }} />
          <button onClick={create} disabled={!definitionId || !name} style={{ padding: "8px 14px", background: "#2563eb", color: "#fff", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Create schedule
          </button>
          {error && <div style={{ color: "#dc2626", marginTop: 8, fontSize: 13 }}>{error}</div>}
        </div>

        <div style={{ background: "#fff", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,0.1)", height: "fit-content" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "#f1f5f9", textAlign: "left" }}>
                <th style={{ padding: 12, fontSize: 13 }}>Name / Definition</th>
                <th style={{ padding: 12, fontSize: 13 }}>Frequency / Period</th>
                <th style={{ padding: 12, fontSize: 13 }}>Next run / Last run</th>
                <th style={{ padding: 12, fontSize: 13 }}>Status</th>
                <th style={{ padding: 12, fontSize: 13 }}></th>
              </tr>
            </thead>
            <tbody>
              {schedules.map((s) => (
                <tr key={s.id} style={{ borderTop: "1px solid #e2e8f0" }}>
                  <td style={{ padding: 12, fontSize: 13 }}>
                    {s.name}
                    <div style={{ color: "#94a3b8", fontSize: 11 }}>{definitionLabel(s.report_definition_id)}</div>
                  </td>
                  <td style={{ padding: 12, fontSize: 12, color: "#64748b" }}>{s.frequency} / {s.period_preset}</td>
                  <td style={{ padding: 12, fontSize: 12, color: "#64748b" }}>
                    {s.next_run ? new Date(s.next_run).toLocaleString() : "-"}
                    <div style={{ color: "#94a3b8" }}>{s.last_run ? `last: ${new Date(s.last_run).toLocaleString()}` : "never run"}</div>
                  </td>
                  <td style={{ padding: 12 }}>
                    <span style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, background: s.status === "ACTIVE" ? "#ecfdf5" : "#f1f5f9", color: s.status === "ACTIVE" ? "#047857" : "#64748b" }}>
                      {s.status}
                    </span>
                  </td>
                  <td style={{ padding: 12, whiteSpace: "nowrap" }}>
                    <button onClick={() => runNow(s.id)} disabled={runningId === s.id} style={{ background: "none", border: "1px solid #cbd5e1", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12, marginRight: 6 }}>
                      {runningId === s.id ? "Running..." : "Run now"}
                    </button>
                    <button onClick={() => togglePause(s)} style={{ background: "none", border: "1px solid #cbd5e1", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12, marginRight: 6 }}>
                      {s.status === "ACTIVE" ? "Pause" : "Resume"}
                    </button>
                    <button onClick={() => remove(s.id)} style={{ background: "none", border: "1px solid #fca5a5", color: "#b91c1c", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {schedules.length === 0 && (
                <tr><td colSpan={5} style={{ padding: 12, color: "#94a3b8", fontSize: 13 }}>No report schedules yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
