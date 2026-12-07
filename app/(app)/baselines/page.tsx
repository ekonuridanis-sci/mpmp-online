"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const KPI_CODES = ["BOILER_DIRECT_EFFICIENCY", "BOILER_SPECIFIC_FUEL_CONSUMPTION", "BOILER_FUEL_ENERGY_INPUT", "BOILER_FUEL_RATE", "BOILER_STEAM_LOAD"];
const PERIOD_PRESETS = ["LAST_7_DAYS", "LAST_30_DAYS", "LAST_90_DAYS", "MONTH_TO_DATE", "QUARTER_TO_DATE", "YEAR_TO_DATE"];

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", marginBottom: 20 }}>
      <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 2 }}>{title}</h2>
      {subtitle && <p style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 12 }}>{subtitle}</p>}
      {children}
    </div>
  );
}

const inputStyle = { padding: 8, border: "1px solid var(--border)", borderRadius: 6 } as const;

export default function BaselinesPage() {
  const [machines, setMachines] = useState<any[]>([]);
  const [machineId, setMachineId] = useState("");
  const [definitionCode, setDefinitionCode] = useState(KPI_CODES[0]);
  const [periodPreset, setPeriodPreset] = useState(PERIOD_PRESETS[1]);
  const [unitLabel, setUnitLabel] = useState("%");
  const [suggestion, setSuggestion] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listMachines().then((ms) => {
      setMachines(ms);
      if (ms.length) setMachineId(ms[0].id);
    });
  }, []);

  function loadHistory() {
    if (!machineId) return;
    api.listBaselines(machineId, definitionCode).then(setHistory).catch((e) => setError(e.message));
  }
  useEffect(loadHistory, [machineId, definitionCode]);

  async function suggest() {
    setBusy(true);
    setError(null);
    setSuggestion(null);
    try {
      const r = await api.suggestBaseline({ machine_id: machineId, definition_code: definitionCode, period_preset: periodPreset, unit_label: unitLabel || undefined });
      setSuggestion(r);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!suggestion?.found) return;
    setBusy(true);
    setError(null);
    try {
      await api.createBaseline({
        machine_id: machineId,
        definition_code: definitionCode,
        baseline_value: suggestion.suggestion.baseline_value,
        unit_label: suggestion.suggestion.unit_label ?? undefined,
        period_start: suggestion.suggestion.period_start,
        period_end: suggestion.suggestion.period_end,
        method: suggestion.suggestion.method,
        sample_count: suggestion.suggestion.sample_count,
      });
      setSuggestion(null);
      loadHistory();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Baselines</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        A baseline is a locked reference value you choose once and keep -- never updated in place. &quot;Changing&quot; a
        baseline means saving a new one; the most recently created baseline for a machine+KPI is the current one, and
        every prior baseline stays in the history below, untouched.
      </p>
      {error && <div style={{ color: "var(--error)", marginBottom: 12, fontSize: 13 }}>{error}</div>}

      <div style={{ background: "var(--surface)", borderRadius: 10, padding: 16, marginBottom: 20, display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-end", boxShadow: "0 1px 3px var(--shadow)" }}>
        <div>
          <label style={{ display: "block", fontSize: 12, marginBottom: 4 }}>Machine</label>
          <select value={machineId} onChange={(e) => setMachineId(e.target.value)} style={inputStyle}>
            {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
          </select>
        </div>
        <div>
          <label style={{ display: "block", fontSize: 12, marginBottom: 4 }}>KPI</label>
          <select value={definitionCode} onChange={(e) => setDefinitionCode(e.target.value)} style={inputStyle}>
            {KPI_CODES.map((k) => (<option key={k} value={k}>{k}</option>))}
          </select>
        </div>
      </div>

      <Section title="Suggest from history" subtitle="Computes a PERIOD_AVERAGE from real calculated values over the chosen period -- shown for review before saving. Nothing is persisted until you click Save.">
        <div style={{ display: "flex", gap: 8, marginBottom: 12, alignItems: "center" }}>
          <select value={periodPreset} onChange={(e) => setPeriodPreset(e.target.value)} style={inputStyle}>
            {PERIOD_PRESETS.map((p) => (<option key={p} value={p}>{p}</option>))}
          </select>
          <input placeholder="unit label (e.g. %)" value={unitLabel} onChange={(e) => setUnitLabel(e.target.value)} style={{ ...inputStyle, width: 130 }} />
          <button onClick={suggest} disabled={busy || !machineId} style={{ padding: "6px 12px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontSize: 13 }}>
            {busy ? "Working..." : "Suggest"}
          </button>
        </div>
        {suggestion && (
          <div>
            {suggestion.found ? (
              <div style={{ border: "1px dashed var(--purple)", borderRadius: 8, padding: 12, background: "var(--purple-bg)" }}>
                <div style={{ fontSize: 22, fontWeight: 700 }}>{suggestion.suggestion.baseline_value.toFixed(2)} {suggestion.suggestion.unit_label}</div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 10 }}>
                  {suggestion.suggestion.method}, {suggestion.suggestion.period_start} to {suggestion.suggestion.period_end} (n={suggestion.suggestion.sample_count})
                </div>
                <button onClick={save} disabled={busy} style={{ padding: "6px 12px", background: "var(--success)", color: "var(--text-primary)", border: "none", borderRadius: 6, fontSize: 13 }}>
                  Save as baseline
                </button>
              </div>
            ) : (
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>{suggestion.message}</div>
            )}
          </div>
        )}
      </Section>

      <Section title={`History (${history.length})`} subtitle="Most recent = current. Older rows are kept for the record and are never edited or deleted.">
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "1px solid var(--border)", color: "var(--text-muted)" }}>
              <th style={{ padding: 8 }}>Value</th>
              <th style={{ padding: 8 }}>Method</th>
              <th style={{ padding: 8 }}>Period</th>
              <th style={{ padding: 8 }}>Samples</th>
              <th style={{ padding: 8 }}>Saved</th>
              <th style={{ padding: 8 }}></th>
            </tr>
          </thead>
          <tbody>
            {history.map((b, i) => (
              <tr key={b.id} style={{ borderBottom: "1px solid var(--border)" }}>
                <td style={{ padding: 8 }}>{b.baseline_value} {b.unit_label}</td>
                <td style={{ padding: 8 }}>{b.method}</td>
                <td style={{ padding: 8 }}>{b.period_start} to {b.period_end}</td>
                <td style={{ padding: 8 }}>{b.sample_count}</td>
                <td style={{ padding: 8 }}>{String(b.created_at).slice(0, 10)}</td>
                <td style={{ padding: 8 }}>
                  {i === 0 && <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 999, background: "var(--success-bg)", color: "var(--success)" }}>Current</span>}
                </td>
              </tr>
            ))}
            {history.length === 0 && (
              <tr><td colSpan={6} style={{ padding: 16, color: "var(--text-muted)", textAlign: "center" }}>No baselines saved yet for this machine/KPI.</td></tr>
            )}
          </tbody>
        </table>
      </Section>
    </div>
  );
}
