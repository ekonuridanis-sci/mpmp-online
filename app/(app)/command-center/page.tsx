"use client";
import { Fragment, useEffect, useState } from "react";
import { api } from "@/lib/api";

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

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div style={{ background: "#fff", borderRadius: 10, padding: 16, boxShadow: "0 1px 3px rgba(0,0,0,0.1)" }}>
      <div style={{ color: "#64748b", fontSize: 12, marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 700 }}>{value}</div>
      {sub && <div style={{ color: "#94a3b8", fontSize: 11, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function healthColor(score: number | null) {
  if (score === null) return "#94a3b8";
  if (score >= 80) return "#047857";
  if (score >= 60) return "#92400e";
  return "#b91c1c";
}

export default function CommandCenterPage() {
  const [summary, setSummary] = useState<any>(null);
  const [health, setHealth] = useState<any[]>([]);
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [actionResult, setActionResult] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  function load() {
    api.getCommandCenterSummary().then(setSummary).catch((e) => setError(e.message));
    api.listMachineHealth().then(setHealth).catch((e) => setError(e.message));
    api.getHealthWeights().then((r) => setWeights(r.weights)).catch(() => {});
  }

  useEffect(load, []);

  async function doSync() {
    setError(null); setActionResult(null);
    try {
      const res = await api.syncOperationalIssues();
      setActionResult(`Opened ${res.opened} new issue(s) from open alerts/diagnostics/recent failure events.`);
      load();
    } catch (e: any) { setError(e.message); }
  }

  async function doRunPriority() {
    setError(null); setActionResult(null);
    try {
      const res = await api.runPriorityEngine();
      setActionResult(`Re-prioritized ${res.processed} open issue(s).`);
      load();
    } catch (e: any) { setError(e.message); }
  }

  async function saveWeights() {
    setError(null);
    try {
      const res = await api.setHealthWeights(weights);
      setWeights(res.weights);
      setActionResult("Health score weights saved.");
      load();
    } catch (e: any) { setError(e.message); }
  }

  const weightSum = Object.values(weights).reduce((s, v) => s + (Number(v) || 0), 0);

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Command Center</h1>
      <p style={{ color: "#64748b", fontSize: 13, marginBottom: 16 }}>
        A trimmed foundation port of the original&apos;s much larger Operational Command Center &amp; Decision Support
        System -- this batch covers the Health Score, the Operational Issue lifecycle, correlation, and priority
        only. There is no Decision Case / human-approval workflow, Verification, Knowledge Base, or Escalation yet;
        this is decision <em>support</em> only, never automatic control -- nothing here executes or dispatches
        anything by itself.
      </p>
      {error && <div style={{ color: "#dc2626", marginBottom: 12, fontSize: 13 }}>{error}</div>}
      {actionResult && <div style={{ color: "#047857", marginBottom: 12, fontSize: 13 }}>{actionResult}</div>}

      {summary && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 20 }}>
          <Tile
            label="Average Health Score"
            value={summary.average_health_score === null ? "N/A" : `${summary.average_health_score}%`}
            sub={`${summary.machines_scored}/${summary.machine_count} machine(s) scorable`}
          />
          <Tile label="Open Alerts" value={String(summary.open_alerts)} />
          <Tile
            label="Open Issues"
            value={String(summary.issues_by_status.filter((s: any) => !["CLOSED", "DISMISSED"].includes(s.status)).reduce((sum: number, s: any) => sum + s.count, 0))}
            sub={summary.issues_by_status.map((s: any) => `${s.status}: ${s.count}`).join(", ") || "none"}
          />
          <Tile
            label="P1/P2 Issues"
            value={String(summary.issues_by_priority_band.filter((p: any) => ["P1_CRITICAL", "P2_HIGH"].includes(p.priority_band)).reduce((sum: number, p: any) => sum + p.count, 0))}
            sub="Critical + High priority bands"
          />
        </div>
      )}

      <Section title="Actions">
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={doSync} style={btnStyle}>Sync issues from alerts/diagnostics/failure events</button>
          <button onClick={doRunPriority} style={btnStyle}>Run priority engine (all open issues)</button>
        </div>
      </Section>

      <Section title="Machine health">
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", color: "#64748b" }}>
              <th style={{ padding: "4px 0" }}>Machine</th>
              <th>Overall</th>
              <th>KPI</th>
              <th>Alerts</th>
              <th>Diagnostics</th>
              <th>Data Quality</th>
              <th>Maintenance</th>
            </tr>
          </thead>
          <tbody>
            {health.map((h) => (
              <Fragment key={h.machine_id}>
                <tr style={{ borderTop: "1px solid #f1f5f9", cursor: "pointer" }} onClick={() => setExpanded(expanded === h.machine_id ? null : h.machine_id)}>
                  <td style={{ padding: "6px 0" }}>{h.machine_code} -- {h.machine_name}</td>
                  <td style={{ color: healthColor(h.overall_score), fontWeight: 700 }}>{h.overall_score === null ? "N/A" : `${h.overall_score}%`}</td>
                  {["kpi_performance", "alerts", "diagnostics", "data_quality", "maintenance_backlog"].map((k) => (
                    <td key={k} style={{ color: healthColor(h.components[k]?.score ?? null) }}>
                      {h.components[k]?.score === null || h.components[k]?.score === undefined ? "N/A" : `${h.components[k].score}%`}
                    </td>
                  ))}
                </tr>
                {expanded === h.machine_id && (
                  <tr>
                    <td colSpan={6} style={{ background: "#f8fafc", padding: 12, fontSize: 12, color: "#475569" }}>
                      {Object.entries(h.components).map(([k, c]: [string, any]) => (
                        <div key={k}><strong>{k}</strong> (weight {c.weight}): {c.message}</div>
                      ))}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
        {health.length === 0 && <p style={{ color: "#94a3b8", fontSize: 13, marginTop: 8 }}>No machines in scope.</p>}
      </Section>

      <Section title="Health score weights">
        <p style={{ color: "#94a3b8", fontSize: 12, marginBottom: 10 }}>
          5 components instead of the original&apos;s stated 7 (see the migration header for why). A component with
          nothing to measure is excluded and the rest renormalize -- it never counts as 0.
          {weightSum > 0 && weightSum.toFixed(2) !== "1.00" && <> Current weights sum to {weightSum.toFixed(2)}, not 1 -- they still renormalize correctly either way.</>}
        </p>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
          {["kpi_performance", "alerts", "diagnostics", "data_quality", "maintenance_backlog"].map((k) => (
            <label key={k} style={{ display: "flex", flexDirection: "column", fontSize: 12, color: "#475569" }}>
              {k}
              <input
                type="number" step="0.05" min="0" value={weights[k] ?? 0}
                onChange={(e) => setWeights({ ...weights, [k]: Number(e.target.value) })}
                style={{ ...inputStyle, width: 90, marginTop: 4 }}
              />
            </label>
          ))}
        </div>
        <button onClick={saveWeights} style={btnStyle}>Save weights</button>
      </Section>
    </div>
  );
}
