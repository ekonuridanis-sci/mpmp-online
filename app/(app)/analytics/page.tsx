"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const KPI_CODES = ["BOILER_DIRECT_EFFICIENCY", "BOILER_SPECIFIC_FUEL_CONSUMPTION", "BOILER_FUEL_ENERGY_INPUT", "BOILER_FUEL_RATE", "BOILER_STEAM_LOAD"];
const PERIOD_PRESETS = ["LAST_7_DAYS", "LAST_30_DAYS", "LAST_90_DAYS", "MONTH_TO_DATE", "QUARTER_TO_DATE", "YEAR_TO_DATE"];
const SUFFICIENCY_COLOR: Record<string, { bg: string; fg: string }> = {
  SUFFICIENT: { bg: "var(--success-bg)", fg: "var(--success)" },
  LIMITED: { bg: "var(--warning-bg)", fg: "var(--warning)" },
  INSUFFICIENT: { bg: "var(--error-bg)", fg: "var(--error)" },
};
const STATUS_COLOR: Record<string, { bg: string; fg: string }> = {
  EXCELLENT: { bg: "var(--success-bg)", fg: "var(--success)" },
  GOOD: { bg: "var(--info-bg)", fg: "var(--info)" },
  NORMAL: { bg: "var(--surface-hover)", fg: "var(--text-secondary)" },
  WARNING: { bg: "var(--warning-bg)", fg: "var(--warning)" },
  CRITICAL: { bg: "var(--error-bg)", fg: "var(--error)" },
  NO_TARGET: { bg: "var(--bg-elevated)", fg: "var(--text-muted)" },
  NO_DATA: { bg: "var(--bg-elevated)", fg: "var(--text-muted)" },
};

function StatusBadge({ value }: { value: string }) {
  const c = STATUS_COLOR[value] ?? { bg: "var(--surface-hover)", fg: "var(--text-muted)" };
  return <span style={{ fontSize: 12, fontWeight: 700, padding: "3px 10px", borderRadius: 999, background: c.bg, color: c.fg }}>{value}</span>;
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", marginBottom: 20 }}>
      <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 2 }}>{title}</h2>
      {subtitle && <p style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 12 }}>{subtitle}</p>}
      {children}
    </div>
  );
}

function SufficiencyBadge({ value }: { value: string }) {
  const c = SUFFICIENCY_COLOR[value] ?? { bg: "var(--surface-hover)", fg: "var(--text-muted)" };
  return <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 999, background: c.bg, color: c.fg }}>{value}</span>;
}

export default function AnalyticsPage() {
  const [machines, setMachines] = useState<any[]>([]);
  const [machineId, setMachineId] = useState("");
  const [kpiCode, setKpiCode] = useState(KPI_CODES[0]);
  const [periodPreset, setPeriodPreset] = useState(PERIOD_PRESETS[1]);
  const [baselineMethod, setBaselineMethod] = useState("HISTORICAL_AVERAGE");
  const [targetValue, setTargetValue] = useState("");
  const [results, setResults] = useState<Record<string, any>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listMachines().then((ms) => {
      setMachines(ms);
      if (ms.length) setMachineId(ms[0].id);
    });
  }, []);

  async function run(kind: string, fn: () => Promise<any>) {
    setBusy(kind);
    setError(null);
    try {
      const r = await fn();
      setResults((prev) => ({ ...prev, [kind]: r }));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  const common = { kpi_code: kpiCode, period_preset: periodPreset };

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Analytics -- KPI Interpretation</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        Baseline / Change / Deviation / Gap / Trend / Degradation / Benchmark are deliberately kept visually and
        structurally separate below -- they answer different questions about the same KPI, never a shared generic
        &quot;difference&quot; number. Every card shows its own data-sufficiency verdict; a result is never fabricated
        when the real data doesn&apos;t support it.
      </p>

      <div style={{ background: "var(--surface)", borderRadius: 10, padding: 16, marginBottom: 20, display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-end", boxShadow: "0 1px 3px var(--shadow)" }}>
        <div>
          <label style={{ display: "block", fontSize: 12, marginBottom: 4 }}>Machine</label>
          <select value={machineId} onChange={(e) => setMachineId(e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6 }}>
            {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
          </select>
        </div>
        <div>
          <label style={{ display: "block", fontSize: 12, marginBottom: 4 }}>KPI</label>
          <select value={kpiCode} onChange={(e) => setKpiCode(e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6 }}>
            {KPI_CODES.map((k) => (<option key={k} value={k}>{k}</option>))}
          </select>
        </div>
        <div>
          <label style={{ display: "block", fontSize: 12, marginBottom: 4 }}>Period</label>
          <select value={periodPreset} onChange={(e) => setPeriodPreset(e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6 }}>
            {PERIOD_PRESETS.map((p) => (<option key={p} value={p}>{p}</option>))}
          </select>
        </div>
      </div>
      {error && <div style={{ color: "var(--error)", marginBottom: 12, fontSize: 13 }}>{error}</div>}

      <Section title="Baseline" subtitle="A reference value for this KPI, computed from real history -- historical average or a fitted linear-regression projection.">
        <div style={{ display: "flex", gap: 8, marginBottom: 12, alignItems: "center" }}>
          <select value={baselineMethod} onChange={(e) => setBaselineMethod(e.target.value)} style={{ padding: 6, border: "1px solid var(--border)", borderRadius: 6, fontSize: 13 }}>
            <option value="HISTORICAL_AVERAGE">Historical average</option>
            <option value="LINEAR_REGRESSION">Linear regression</option>
          </select>
          <button onClick={() => run("baseline", () => api.runBaseline(machineId, { ...common, method: baselineMethod }))} disabled={busy === "baseline" || !machineId} style={{ padding: "6px 12px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontSize: 13 }}>
            {busy === "baseline" ? "Running..." : "Run"}
          </button>
        </div>
        {results.baseline && (
          <div>
            <SufficiencyBadge value={results.baseline.data_sufficiency} />
            <div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}>{results.baseline.payload.value !== null ? results.baseline.payload.value.toFixed(2) : "--"}</div>
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{results.baseline.payload.message || `${results.baseline.payload.method}, n=${results.baseline.payload.n}`}</div>
          </div>
        )}
      </Section>

      <Section title="Change" subtitle="Current period vs. the immediately preceding period of the same length.">
        <button onClick={() => run("change", () => api.runChange(machineId, common))} disabled={busy === "change" || !machineId} style={{ padding: "6px 12px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontSize: 13, marginBottom: 12 }}>
          {busy === "change" ? "Running..." : "Run"}
        </button>
        {results.change && (
          <div>
            <SufficiencyBadge value={results.change.data_sufficiency} />
            {results.change.payload.change_absolute !== undefined ? (
              <>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}>
                  {results.change.payload.change_absolute >= 0 ? "+" : ""}{results.change.payload.change_absolute.toFixed(2)}
                  {results.change.payload.change_pct !== null && <span style={{ fontSize: 14, color: "var(--text-muted)" }}> ({results.change.payload.change_pct.toFixed(1)}%)</span>}
                </div>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>current vs previous: {results.change.payload.current_value.toFixed(2)} vs {results.change.payload.previous_value.toFixed(2)}</div>
              </>
            ) : (
              <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 6 }}>{results.change.payload.message}</div>
            )}
          </div>
        )}
      </Section>

      <Section title="Deviation" subtitle="Current period vs. a historical-average baseline over a wider preceding window -- NOT the same number as Change.">
        <button onClick={() => run("deviation", () => api.runDeviation(machineId, common))} disabled={busy === "deviation" || !machineId} style={{ padding: "6px 12px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontSize: 13, marginBottom: 12 }}>
          {busy === "deviation" ? "Running..." : "Run"}
        </button>
        {results.deviation && (
          <div>
            <SufficiencyBadge value={results.deviation.data_sufficiency} />
            {results.deviation.payload.deviation_absolute !== undefined ? (
              <>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}>
                  {results.deviation.payload.deviation_absolute >= 0 ? "+" : ""}{results.deviation.payload.deviation_absolute.toFixed(2)}
                  {results.deviation.payload.deviation_pct !== null && <span style={{ fontSize: 14, color: "var(--text-muted)" }}> ({results.deviation.payload.deviation_pct.toFixed(1)}%)</span>}
                </div>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>current vs baseline: {results.deviation.payload.current_value.toFixed(2)} vs {results.deviation.payload.baseline_value.toFixed(2)} (n={results.deviation.payload.baseline_n})</div>
              </>
            ) : (
              <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 6 }}>{results.deviation.payload.message}</div>
            )}
          </div>
        )}
      </Section>

      <Section title="Gap" subtitle="Actual vs. target. Leave the override blank to auto-resolve a configured target (Targets page); fill it in to test a hypothetical target instead -- an explicit value here always wins.">
        <div style={{ display: "flex", gap: 8, marginBottom: 12, alignItems: "center" }}>
          <input placeholder="target value (optional override)" value={targetValue} onChange={(e) => setTargetValue(e.target.value)} style={{ padding: 6, border: "1px solid var(--border)", borderRadius: 6, fontSize: 13, width: 180 }} />
          <button
            onClick={() => run("gap", () => api.runGap(machineId, { ...common, ...(targetValue !== "" ? { target_value: Number(targetValue) } : {}) }))}
            disabled={busy === "gap" || !machineId}
            style={{ padding: "6px 12px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontSize: 13 }}
          >
            {busy === "gap" ? "Running..." : "Run"}
          </button>
        </div>
        {results.gap && (
          <div>
            <SufficiencyBadge value={results.gap.data_sufficiency} />
            {results.gap.payload.gap_absolute !== undefined ? (
              <>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}>
                  {results.gap.payload.gap_absolute >= 0 ? "+" : ""}{results.gap.payload.gap_absolute.toFixed(2)}
                  <span style={{ fontSize: 14, color: "var(--text-muted)", marginLeft: 8 }}>{results.gap.payload.gap_label}</span>
                </div>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>actual vs target: {results.gap.payload.current_value.toFixed(2)} vs {results.gap.payload.target_value}</div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                  {results.gap.payload.target_source?.kind === "EXPLICIT"
                    ? "target: explicit override"
                    : `target: auto-resolved (${results.gap.payload.target_source?.scope_type} scope)${results.gap.payload.target_source?.note ? ` -- ${results.gap.payload.target_source.note}` : ""}`}
                </div>
              </>
            ) : (
              <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 6 }}>{results.gap.payload.message}</div>
            )}
          </div>
        )}
      </Section>

      <Section title="Trend" subtitle="Real linear regression over the period's own calculated values, with a genuine Student-t p-value -- STABLE unless p < 0.05.">
        <button onClick={() => run("trend", () => api.runTrend(machineId, common))} disabled={busy === "trend" || !machineId} style={{ padding: "6px 12px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontSize: 13, marginBottom: 12 }}>
          {busy === "trend" ? "Running..." : "Run"}
        </button>
        {results.trend && (
          <div>
            <SufficiencyBadge value={results.trend.data_sufficiency} />
            <div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}>{results.trend.payload.classification}</div>
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {results.trend.payload.slope !== null ? `slope=${results.trend.payload.slope.toFixed(4)}, p=${results.trend.payload.p_value.toFixed(3)}, n=${results.trend.payload.n}` : results.trend.payload.message}
            </div>
          </div>
        )}
      </Section>

      <Section title="Potential Performance Degradation" subtitle="Never phrased as caused by anything, and never 'failure', 'fault', or 'broken' -- a statistical observation about trend direction only.">
        <button onClick={() => run("degradation", () => api.runDegradation(machineId, common))} disabled={busy === "degradation" || !machineId} style={{ padding: "6px 12px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontSize: 13, marginBottom: 12 }}>
          {busy === "degradation" ? "Running..." : "Run"}
        </button>
        {results.degradation && (
          <div style={results.degradation.payload.flagged ? { border: "1px dashed var(--error)", borderRadius: 8, padding: 12, background: "var(--error-bg)" } : {}}>
            <SufficiencyBadge value={results.degradation.data_sufficiency} />
            <div style={{ fontSize: 13, marginTop: 6 }}>{results.degradation.payload.message}</div>
          </div>
        )}
      </Section>

      <Section title="Benchmark" subtitle="This machine vs. real peers of the same machine type in your organization -- NOT_COMPARABLE is shown explicitly, never hidden.">
        <button onClick={() => run("benchmark", () => api.runBenchmark(machineId, common))} disabled={busy === "benchmark" || !machineId} style={{ padding: "6px 12px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontSize: 13, marginBottom: 12 }}>
          {busy === "benchmark" ? "Running..." : "Run"}
        </button>
        {results.benchmark && (
          <div>
            {results.benchmark.payload.status === "COMPARABLE" ? (
              <>
                <div style={{ fontSize: 22, fontWeight: 700 }}>{results.benchmark.payload.percentile.toFixed(0)}th percentile</div>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  this machine: {results.benchmark.payload.current_value.toFixed(2)}, peer average: {results.benchmark.payload.peer_average.toFixed(2)} ({results.benchmark.payload.peer_count} peers)
                </div>
              </>
            ) : (
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>{results.benchmark.payload.message}</div>
            )}
          </div>
        )}
      </Section>

      <Section title="Target Status" subtitle="EXCELLENT/GOOD/NORMAL/WARNING/CRITICAL classification against the resolved target's own configured deviation bands (batch 9) -- never a hardcoded threshold in code. NO_TARGET and NO_DATA are shown honestly, never guessed.">
        <button onClick={() => run("status", () => api.getKpiStatus(machineId, kpiCode, periodPreset))} disabled={busy === "status" || !machineId} style={{ padding: "6px 12px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontSize: 13, marginBottom: 12 }}>
          {busy === "status" ? "Running..." : "Run"}
        </button>
        {results.status && (
          <div>
            <StatusBadge value={results.status.status} />
            <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 8 }}>
              actual: {results.status.actual !== null ? results.status.actual.toFixed(2) : "--"}
              {results.status.target && <> vs target: {results.status.target.target_value} ({results.status.target.scope_type.toLowerCase()} scope)</>}
            </div>
            {results.status.variance && <div style={{ fontSize: 13, fontWeight: 600, marginTop: 4 }}>{results.status.variance.variance_label}</div>}
            {results.status.target_note && <div style={{ fontSize: 11, color: "var(--warning)", marginTop: 4 }}>{results.status.target_note}</div>}
            {!results.status.target && <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 6 }}>No target configured for this machine/KPI -- set one on the Targets page.</div>}
          </div>
        )}
      </Section>

      <Section title="Reference Baseline" subtitle="A locked, manually-saved baseline value (batch 9) -- structurally distinct from the dynamically-computed Baseline card above: that one recomputes from history on every run, this one is a fixed reference you chose and saved once, on the Baselines page.">
        <button onClick={() => run("status", () => api.getKpiStatus(machineId, kpiCode, periodPreset))} disabled={busy === "status" || !machineId} style={{ padding: "6px 12px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontSize: 13, marginBottom: 12 }}>
          {busy === "status" ? "Running..." : "Run"}
        </button>
        {results.status && (
          <div>
            {results.status.baseline ? (
              <>
                <div style={{ fontSize: 22, fontWeight: 700 }}>{results.status.baseline.baseline_value.toFixed(2)}</div>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  method: {results.status.baseline.method}, period {results.status.baseline.period_start} to {results.status.baseline.period_end} (n={results.status.baseline.sample_count})
                </div>
                {results.status.baseline_variance_absolute !== null && (
                  <div style={{ fontSize: 13, fontWeight: 600, marginTop: 4 }}>
                    actual vs this baseline: {results.status.baseline_variance_absolute >= 0 ? "+" : ""}{results.status.baseline_variance_absolute.toFixed(2)}
                  </div>
                )}
              </>
            ) : (
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>No reference baseline saved yet for this machine/KPI -- save one on the Baselines page.</div>
            )}
          </div>
        )}
      </Section>
    </div>
  );
}
