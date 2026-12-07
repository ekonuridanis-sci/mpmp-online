"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const KPI_CODES = ["BOILER_DIRECT_EFFICIENCY", "BOILER_SPECIFIC_FUEL_CONSUMPTION", "BOILER_FUEL_ENERGY_INPUT", "BOILER_FUEL_RATE", "BOILER_STEAM_LOAD"];

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", marginBottom: 20 }}>
      <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 2 }}>{title}</h2>
      {subtitle && <p style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 12 }}>{subtitle}</p>}
      {children}
    </div>
  );
}

export default function WhatIfPage() {
  const [machines, setMachines] = useState<any[]>([]);
  const [machineId, setMachineId] = useState("");
  const [kpiCode, setKpiCode] = useState(KPI_CODES[0]);
  const [overrides, setOverrides] = useState<{ code: string; value: string }[]>([{ code: "", value: "" }]);
  const [scenarios, setScenarios] = useState<any[]>([]);
  const [current, setCurrent] = useState<any | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.listMachines().then((ms) => {
      setMachines(ms);
      if (ms.length) setMachineId(ms[0].id);
    });
  }, []);

  function load(id: string) {
    if (!id) return;
    api.listScenarios(id).then(setScenarios).catch((e) => setError(e.message));
  }
  useEffect(() => { load(machineId); }, [machineId]);

  function updateOverride(i: number, field: "code" | "value", v: string) {
    setOverrides((prev) => prev.map((o, idx) => (idx === i ? { ...o, [field]: v } : o)));
  }
  function addOverrideRow() {
    setOverrides((prev) => [...prev, { code: "", value: "" }]);
  }
  function removeOverrideRow(i: number) {
    setOverrides((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function run() {
    setBusy(true);
    setError(null);
    setCurrent(null);
    try {
      const overrideObj: Record<string, number> = {};
      for (const o of overrides) {
        if (o.code.trim() === "") continue;
        overrideObj[o.code.trim()] = Number(o.value);
      }
      const r = await api.runWhatIf(machineId, { kpi_code: kpiCode, overrides: overrideObj });
      setCurrent(r);
      load(machineId);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>What-If Scenarios</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        Hypothetical only -- this reads the machine&apos;s latest real calculated batch as a starting point, applies
        your overrides, and runs them through the exact same calculation engine every production batch uses. Nothing
        here ever writes to production measurement or calculation records. An unrealistic override (e.g. an
        implausible fuel cut) is rejected by that same engine&apos;s own existing ceiling, not a separate check.
      </p>

      <div style={{ background: "var(--surface)", borderRadius: 10, padding: 16, marginBottom: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
        <div style={{ display: "flex", gap: 16, alignItems: "flex-end", flexWrap: "wrap", marginBottom: 14 }}>
          <div>
            <label style={{ display: "block", fontSize: 12, marginBottom: 4 }}>Machine</label>
            <select value={machineId} onChange={(e) => setMachineId(e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6 }}>
              {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
            </select>
          </div>
          <div>
            <label style={{ display: "block", fontSize: 12, marginBottom: 4 }}>Target KPI</label>
            <select value={kpiCode} onChange={(e) => setKpiCode(e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6 }}>
              {KPI_CODES.map((k) => (<option key={k} value={k}>{k}</option>))}
            </select>
          </div>
        </div>

        <div style={{ marginBottom: 10, fontSize: 12, color: "var(--text-muted)" }}>Parameter overrides (parameter_code = hypothetical value):</div>
        {overrides.map((o, i) => (
          <div key={i} style={{ display: "flex", gap: 8, marginBottom: 8 }}>
            <input placeholder="parameter_code" value={o.code} onChange={(e) => updateOverride(i, "code", e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6, width: 220 }} />
            <input placeholder="value" value={o.value} onChange={(e) => updateOverride(i, "value", e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6, width: 140 }} />
            <button onClick={() => removeOverrideRow(i)} style={{ padding: "6px 10px", background: "var(--surface-hover)", color: "var(--text-secondary)", border: "none", borderRadius: 6, fontSize: 12 }}>Remove</button>
          </div>
        ))}
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={addOverrideRow} style={{ padding: "6px 12px", background: "var(--surface-hover)", color: "var(--text-secondary)", border: "none", borderRadius: 6, fontSize: 13 }}>+ Add override</button>
          <button onClick={run} disabled={busy || !machineId} style={{ padding: "6px 16px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontSize: 13 }}>
            {busy ? "Running..." : "Run scenario"}
          </button>
        </div>
      </div>
      {error && <div style={{ color: "var(--error)", marginBottom: 12, fontSize: 13 }}>{error}</div>}

      {current && (
        <div style={{ border: "2px dashed var(--purple)", borderRadius: 10, padding: 20, marginBottom: 20, background: "var(--purple-bg)" }}>
          <div style={{ fontSize: 11, textTransform: "uppercase", color: "var(--purple)", fontWeight: 700, marginBottom: 8 }}>Hypothetical result -- read-only, not saved to production data</div>
          <div style={{ fontSize: 22, fontWeight: 700 }}>
            {current.result_status === "CALCULATED" ? current.result_value?.toFixed(3) : current.result_status}
          </div>
          {current.trace?.baseline_value !== null && current.trace?.hypothetical_value !== null && current.trace?.delta !== null && (
            <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 4 }}>
              baseline {current.trace.baseline_value.toFixed(3)} -&gt; hypothetical {current.trace.hypothetical_value.toFixed(3)} (delta {current.trace.delta >= 0 ? "+" : ""}{current.trace.delta.toFixed(3)})
            </div>
          )}
          {current.trace?.warnings?.length > 0 && (
            <div style={{ fontSize: 12, color: "var(--error)", marginTop: 6 }}>{current.trace.warnings.join("; ")}</div>
          )}
        </div>
      )}

      <Section title={`Scenario history (${scenarios.length})`}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "1px solid var(--border)", color: "var(--text-muted)" }}>
              <th style={{ padding: 8 }}>KPI</th>
              <th style={{ padding: 8 }}>Status</th>
              <th style={{ padding: 8 }}>Value</th>
              <th style={{ padding: 8 }}>When</th>
              <th style={{ padding: 8 }}></th>
            </tr>
          </thead>
          <tbody>
            {scenarios.map((s) => (
              <>
                <tr key={s.id} style={{ borderBottom: "1px solid var(--border)" }}>
                  <td style={{ padding: 8 }}>{s.kpi_code}</td>
                  <td style={{ padding: 8 }}>{s.result_status}</td>
                  <td style={{ padding: 8 }}>{s.result_value !== null ? s.result_value.toFixed(3) : "--"}</td>
                  <td style={{ padding: 8 }}>{new Date(s.created_at).toLocaleString()}</td>
                  <td style={{ padding: 8 }}>
                    <button onClick={() => setExpanded(expanded === s.id ? null : s.id)} style={{ padding: "4px 10px", background: "var(--surface-hover)", color: "var(--text-secondary)", border: "none", borderRadius: 6, fontSize: 12 }}>
                      {expanded === s.id ? "Hide trace" : "Trace"}
                    </button>
                  </td>
                </tr>
                {expanded === s.id && (
                  <tr key={s.id + "-trace"}>
                    <td colSpan={5} style={{ padding: 10, background: "var(--bg-elevated)" }}>
                      <pre style={{ fontSize: 11, whiteSpace: "pre-wrap", margin: 0 }}>{JSON.stringify(s.trace, null, 2)}</pre>
                    </td>
                  </tr>
                )}
              </>
            ))}
            {scenarios.length === 0 && (
              <tr><td colSpan={5} style={{ padding: 16, color: "var(--text-muted)", textAlign: "center" }}>No scenarios run yet.</td></tr>
            )}
          </tbody>
        </table>
      </Section>
    </div>
  );
}
