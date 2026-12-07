"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const CHECK_TYPES = ["RANGE_CHECK", "MISSING_VALUE", "STALE_DATA", "DUPLICATE_VALUE", "RATE_OF_CHANGE"];

// Only these two check types actually read a rule's threshold_value
// (STALE_DATA: max age in hours; RATE_OF_CHANGE: max rate per hour).
// RANGE_CHECK always reads its bounds from the parameter's own
// soft_min/soft_max/hard_min/hard_max (set on the parameter definition,
// not here), and MISSING_VALUE/DUPLICATE_VALUE are binary checks with no
// threshold -- a value typed into this field for those three would be
// silently ignored, so the input is disabled for them rather than
// accepting a number that does nothing.
const THRESHOLD_USING_CHECKS = ["STALE_DATA", "RATE_OF_CHANGE"];
const RANGE_CHECK_NOTE = "RANGE_CHECK uses the parameter's own configured soft/hard min & max (Reference Data) -- not a threshold set here.";

const inputStyle = { padding: 6, border: "1px solid var(--border)", borderRadius: 6 } as const;
const btnStyle = { padding: "6px 10px", background: "var(--surface-active)", color: "var(--text-primary)", border: "none", borderRadius: 6, fontSize: 12, cursor: "pointer" } as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", marginBottom: 20 }}>
      <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>{title}</h2>
      {children}
    </div>
  );
}

function ScoreBar({ label, dim }: { label: string; dim: { score: number | null; sample_count: number; message: string } }) {
  const color = dim.score === null ? "var(--text-muted)" : dim.score >= 90 ? "var(--success)" : dim.score >= 70 ? "var(--warning)" : "var(--error)";
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
        <strong style={{ textTransform: "capitalize" }}>{label}</strong>
        <span style={{ color }}>{dim.score === null ? "N/A" : `${dim.score}%`}</span>
      </div>
      <div style={{ color: "var(--text-muted)", fontSize: 11 }}>{dim.message}</div>
    </div>
  );
}

export default function DataQualityPage() {
  const [machines, setMachines] = useState<any[]>([]);
  const [machineId, setMachineId] = useState("");
  const [rules, setRules] = useState<any[]>([]);
  const [scores, setScores] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [checkResult, setCheckResult] = useState<string | null>(null);

  const [ruleType, setRuleType] = useState("RANGE_CHECK");
  const [ruleThreshold, setRuleThreshold] = useState("");

  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");

  function loadRules() {
    api.listDataQualityRules().then(setRules).catch((e) => setError(e.message));
  }

  function loadScores() {
    if (!machineId) { setScores([]); return; }
    api.listDataQualityScores(machineId).then(setScores).catch(() => setScores([]));
  }

  useEffect(() => {
    api.listMachines().then(setMachines);
    loadRules();
  }, []);

  useEffect(() => { loadScores(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [machineId]);

  async function addRule() {
    setError(null);
    try {
      const threshold = THRESHOLD_USING_CHECKS.includes(ruleType) && ruleThreshold ? Number(ruleThreshold) : undefined;
      await api.createDataQualityRule({ check_type: ruleType, threshold_value: threshold });
      setRuleThreshold("");
      loadRules();
    } catch (e: any) { setError(e.message); }
  }

  async function toggleRule(rule: any) {
    setError(null);
    try {
      await api.updateDataQualityRule(rule.id, { is_active: !rule.is_active });
      loadRules();
    } catch (e: any) { setError(e.message); }
  }

  async function runChecks() {
    setError(null); setCheckResult(null);
    try {
      const res = await api.runDataQualityChecks(machineId ? { machine_id: machineId } : {});
      setCheckResult(`Checked ${res.checked} reading(s): ${res.valid} valid, ${res.warning} with warning, ${res.invalid} invalid.`);
    } catch (e: any) { setError(e.message); }
  }

  async function computeScore() {
    setError(null);
    try {
      await api.computeDataQualityScore({ machine_id: machineId, period_start: periodStart, period_end: periodEnd });
      loadScores();
    } catch (e: any) { setError(e.message); }
  }

  const latest = scores.find((s) => s.is_latest);

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Data Quality</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        5 of the original&apos;s 13 quality checks are implemented here (range, missing value, staleness, duplicate,
        rate of change), scored across 4 dimensions instead of the original&apos;s 7. A dimension&apos;s score is
        never fabricated as 0 when there is nothing to measure -- it is left blank (N/A), and weights renormalize
        across only the dimensions that could actually be scored.
      </p>
      {error && <div style={{ color: "var(--error)", marginBottom: 12, fontSize: 13 }}>{error}</div>}
      {checkResult && <div style={{ color: "var(--success)", marginBottom: 12, fontSize: 13 }}>{checkResult}</div>}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        <Section title="Quality rules">
          <div style={{ display: "flex", gap: 6, marginBottom: 4, flexWrap: "wrap" }}>
            <select value={ruleType} onChange={(e) => setRuleType(e.target.value)} style={inputStyle}>
              {CHECK_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
            </select>
            <input
              type="number"
              value={ruleThreshold}
              onChange={(e) => setRuleThreshold(e.target.value)}
              placeholder={THRESHOLD_USING_CHECKS.includes(ruleType) ? "Threshold (optional)" : "Not used by this check"}
              disabled={!THRESHOLD_USING_CHECKS.includes(ruleType)}
              style={{ ...inputStyle, width: 160, background: THRESHOLD_USING_CHECKS.includes(ruleType) ? "var(--text-primary)" : "var(--border)", color: THRESHOLD_USING_CHECKS.includes(ruleType) ? "inherit" : "var(--text-muted)" }}
            />
            <button onClick={addRule} style={btnStyle}>Add rule (global)</button>
          </div>
          {ruleType === "RANGE_CHECK" && <p style={{ color: "var(--text-muted)", fontSize: 11, marginBottom: 12 }}>{RANGE_CHECK_NOTE}</p>}
          {ruleType !== "RANGE_CHECK" && !THRESHOLD_USING_CHECKS.includes(ruleType) && (
            <p style={{ color: "var(--text-muted)", fontSize: 11, marginBottom: 12 }}>{ruleType} is a pass/fail check with no threshold.</p>
          )}
          {THRESHOLD_USING_CHECKS.includes(ruleType) && <div style={{ marginBottom: 12 }} />}
          {rules.map((r) => (
            <div key={r.id} style={{ borderBottom: "1px solid var(--border)", padding: "6px 0", fontSize: 13, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>
                <strong>{r.check_type}</strong>{r.threshold_value !== null && <> (threshold: {r.threshold_value})</>}
                {r.parameter_definition_id && <span style={{ color: "var(--text-muted)" }}> &middot; parameter-scoped</span>}
                {r.machine_type_id && <span style={{ color: "var(--text-muted)" }}> &middot; machine-type-scoped</span>}
              </span>
              <button onClick={() => toggleRule(r)} style={{ ...btnStyle, background: r.is_active ? "var(--text-primary)" : "var(--text-primary)", color: r.is_active ? "var(--error)" : "var(--text-primary)", border: r.is_active ? "1px solid var(--error)" : "none" }}>
                {r.is_active ? "Deactivate" : "Activate"}
              </button>
            </div>
          ))}
          {rules.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No quality rules yet -- without a rule, readings stay UNDER_REVIEW forever.</p>}
        </Section>

        <Section title="Run checks">
          <p style={{ color: "var(--text-muted)", fontSize: 12, marginBottom: 10 }}>
            Runs every active rule applicable to each reading (global, plus machine-type/parameter-scoped) and
            updates quality_status -- never touches the reading&apos;s value.
          </p>
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <select value={machineId} onChange={(e) => setMachineId(e.target.value)} style={{ ...inputStyle, width: 220 }}>
              <option value="">-- all machines --</option>
              {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
            </select>
            <button onClick={runChecks} style={btnStyle}>Run checks</button>
          </div>
        </Section>
      </div>

      <Section title="Data quality score">
        <div style={{ display: "flex", gap: 6, marginBottom: 16, flexWrap: "wrap", alignItems: "center" }}>
          <select value={machineId} onChange={(e) => setMachineId(e.target.value)} style={{ ...inputStyle, width: 220 }}>
            <option value="">-- select machine --</option>
            {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
          </select>
          <input type="datetime-local" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} style={inputStyle} />
          <input type="datetime-local" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} style={inputStyle} />
          <button onClick={computeScore} style={btnStyle} disabled={!machineId || !periodStart || !periodEnd}>Compute score</button>
        </div>

        {latest ? (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
            <div>
              <p style={{ fontSize: 28, fontWeight: 700, marginBottom: 4 }}>
                {latest.overall_score === null ? "N/A" : `${latest.overall_score}%`}
              </p>
              <p style={{ color: "var(--text-muted)", fontSize: 12 }}>
                {latest.status === "INSUFFICIENT_DATA" ? "Insufficient data to score this period." : `${new Date(latest.period_start).toLocaleDateString()} -- ${new Date(latest.period_end).toLocaleDateString()}`}
              </p>
            </div>
            <div>
              {Object.entries(latest.dimension_scores as Record<string, any>).map(([k, v]) => (
                <ScoreBar key={k} label={k} dim={v} />
              ))}
            </div>
          </div>
        ) : (
          <p style={{ color: "var(--text-muted)", fontSize: 13 }}>{machineId ? "No score computed yet for this machine." : "Select a machine to see its latest score."}</p>
        )}
      </Section>
    </div>
  );
}
