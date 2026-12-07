"use client";
import { Fragment, useEffect, useState } from "react";
import { api } from "@/lib/api";

const RESULT_NEXT_ACTION: Record<string, string> = {
  OPEN: "Acknowledge",
  ACKNOWLEDGED: "Start progress",
  IN_PROGRESS: "Resolve",
};
const RESULT_NEXT_STATUS: Record<string, string> = {
  OPEN: "ACKNOWLEDGED",
  ACKNOWLEDGED: "IN_PROGRESS",
  IN_PROGRESS: "RESOLVED",
};
const BAND_COLOR: Record<string, { bg: string; fg: string }> = {
  LOW: { bg: "var(--success-bg)", fg: "var(--success)" },
  MEDIUM: { bg: "var(--warning-bg)", fg: "var(--warning)" },
  HIGH: { bg: "var(--error-bg)", fg: "var(--error)" },
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", marginBottom: 24 }}>
      <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>{title}</h2>
      {children}
    </div>
  );
}

export default function DiagnosticsPage() {
  const [machineTypes, setMachineTypes] = useState<any[]>([]);
  const [alertRules, setAlertRules] = useState<any[]>([]);
  const [machines, setMachines] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [actionsByResult, setActionsByResult] = useState<Record<string, any[]>>({});
  const [expandedResult, setExpandedResult] = useState<string | null>(null);
  const [actionDraft, setActionDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [ruleCode, setRuleCode] = useState("");
  const [ruleName, setRuleName] = useState("");
  const [machineTypeId, setMachineTypeId] = useState("");
  const [alertRuleCode, setAlertRuleCode] = useState("");
  const [potentialCauses, setPotentialCauses] = useState("");
  const [recommendedInspections, setRecommendedInspections] = useState("");
  const [baseConfidence, setBaseConfidence] = useState("60");
  const [severityPoints, setSeverityPoints] = useState("30");
  const [supportPoints, setSupportPoints] = useState("10");
  const [persistencePoints, setPersistencePoints] = useState("1");
  const [recurrencePoints, setRecurrencePoints] = useState("15");

  const [evalRuleId, setEvalRuleId] = useState("");
  const [evalMachineId, setEvalMachineId] = useState("");

  function loadRules() {
    api.listDiagnosticRules().then(setRules).catch((e) => setError(e.message));
  }
  function loadResults() {
    api.listDiagnosticResults().then(setResults).catch((e) => setError(e.message));
  }

  useEffect(() => {
    api.listMachineTypes().then((mt) => {
      setMachineTypes(mt);
      if (mt.length) setMachineTypeId(mt[0].id);
    });
    api.listAlertRules().then(setAlertRules);
    api.listMachines().then((ms) => {
      setMachines(ms);
      if (ms.length) setEvalMachineId(ms[0].id);
    });
    loadRules();
    loadResults();
  }, []);

  const machineLabel = (id: string) => {
    const m = machines.find((m) => m.id === id);
    return m ? `${m.code} -- ${m.name}` : id.slice(0, 8);
  };
  const ruleLabel = (id: string) => {
    const r = rules.find((r) => r.id === id);
    return r ? r.name : id.slice(0, 8);
  };

  async function createRule() {
    setError(null);
    try {
      await api.createDiagnosticRule({
        code: ruleCode, name: ruleName, machine_type_id: machineTypeId,
        conditions: [{ type: "ALERT_OPEN", rule_code: alertRuleCode }],
        potential_causes: potentialCauses, recommended_inspections: recommendedInspections,
        base_confidence: Number(baseConfidence), severity_points: Number(severityPoints),
        support_points_per_condition: Number(supportPoints), persistence_points_per_hour: Number(persistencePoints),
        recurrence_points: Number(recurrencePoints),
      });
      setRuleCode(""); setRuleName(""); setAlertRuleCode(""); setPotentialCauses(""); setRecommendedInspections("");
      loadRules();
      if (rules.length === 0) setEvalRuleId("");
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function evaluate() {
    setError(null);
    if (!evalRuleId || !evalMachineId) {
      setError("Pick a diagnostic rule and a machine first.");
      return;
    }
    try {
      await api.raiseDiagnosticResult({ diagnostic_rule_id: evalRuleId, machine_id: evalMachineId });
      loadResults();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function advanceResult(r: any) {
    const nextStatus = RESULT_NEXT_STATUS[r.status];
    if (!nextStatus) return;
    await api.updateDiagnosticResultStatus(r.id, nextStatus);
    loadResults();
  }

  function loadActions(resultId: string) {
    api.listDiagnosticActions(resultId).then((rows) => setActionsByResult((prev) => ({ ...prev, [resultId]: rows })));
  }

  function toggleExpand(resultId: string) {
    if (expandedResult === resultId) {
      setExpandedResult(null);
      return;
    }
    setExpandedResult(resultId);
    setActionDraft("");
    if (!actionsByResult[resultId]) loadActions(resultId);
  }

  async function addAction(resultId: string) {
    if (!actionDraft.trim()) return;
    await api.createDiagnosticAction(resultId, { description: actionDraft });
    setActionDraft("");
    loadActions(resultId);
  }

  async function toggleActionDone(actionId: string, resultId: string, currentStatus: string) {
    await api.updateDiagnosticAction(actionId, { status: currentStatus === "DONE" ? "OPEN" : "DONE" });
    loadActions(resultId);
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Diagnostics &amp; Machine Events</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        Authored diagnostic rules matched against real currently-open alerts (no background scan exists here --
        see &quot;Evaluate a rule&quot; below to raise or refresh a diagnostic on demand). Each rule in this UI
        is built from a single ALERT_OPEN condition against one Alert Rule code; the API itself supports multiple
        conditions and the TREND condition type, which this ported platform does not evaluate (no trend/historian
        engine). Machine-level event timelines live on each machine&apos;s own detail page.
      </p>

      <Section title="New diagnostic rule">
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 10 }}>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Code</label>
            <input value={ruleCode} onChange={(e) => setRuleCode(e.target.value)} style={{ width: "100%", padding: 8, border: "1px solid var(--border)", borderRadius: 6 }} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Name</label>
            <input value={ruleName} onChange={(e) => setRuleName(e.target.value)} style={{ width: "100%", padding: 8, border: "1px solid var(--border)", borderRadius: 6 }} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Machine type</label>
            <select value={machineTypeId} onChange={(e) => setMachineTypeId(e.target.value)} style={{ width: "100%", padding: 8, border: "1px solid var(--border)", borderRadius: 6 }}>
              {machineTypes.map((mt) => (<option key={mt.id} value={mt.id}>{mt.name}</option>))}
            </select>
          </div>
          <div style={{ gridColumn: "span 3" }}>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Grounded in alert rule (ALERT_OPEN condition)</label>
            <select value={alertRuleCode} onChange={(e) => setAlertRuleCode(e.target.value)} style={{ width: "100%", padding: 8, border: "1px solid var(--border)", borderRadius: 6 }}>
              <option value="">-- select an alert rule --</option>
              {alertRules.map((ar) => (<option key={ar.id} value={ar.code}>{ar.code} -- {ar.name}</option>))}
            </select>
          </div>
          <div style={{ gridColumn: "span 3" }}>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Potential causes (hypothesis -- never &quot;confirmed cause&quot;)</label>
            <textarea value={potentialCauses} onChange={(e) => setPotentialCauses(e.target.value)} rows={2} style={{ width: "100%", padding: 8, border: "1px solid var(--border)", borderRadius: 6 }} />
          </div>
          <div style={{ gridColumn: "span 3" }}>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Recommended inspections</label>
            <textarea value={recommendedInspections} onChange={(e) => setRecommendedInspections(e.target.value)} rows={2} style={{ width: "100%", padding: 8, border: "1px solid var(--border)", borderRadius: 6 }} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Base confidence (0-100)</label>
            <input type="number" value={baseConfidence} onChange={(e) => setBaseConfidence(e.target.value)} style={{ width: "100%", padding: 8, border: "1px solid var(--border)", borderRadius: 6 }} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Severity points</label>
            <input type="number" value={severityPoints} onChange={(e) => setSeverityPoints(e.target.value)} style={{ width: "100%", padding: 8, border: "1px solid var(--border)", borderRadius: 6 }} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Support pts / condition</label>
            <input type="number" value={supportPoints} onChange={(e) => setSupportPoints(e.target.value)} style={{ width: "100%", padding: 8, border: "1px solid var(--border)", borderRadius: 6 }} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Persistence pts / hour</label>
            <input type="number" value={persistencePoints} onChange={(e) => setPersistencePoints(e.target.value)} style={{ width: "100%", padding: 8, border: "1px solid var(--border)", borderRadius: 6 }} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Recurrence points</label>
            <input type="number" value={recurrencePoints} onChange={(e) => setRecurrencePoints(e.target.value)} style={{ width: "100%", padding: 8, border: "1px solid var(--border)", borderRadius: 6 }} />
          </div>
        </div>
        <button onClick={createRule} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
          Create rule
        </button>
        {error && <div style={{ color: "var(--error)", marginTop: 8, fontSize: 13 }}>{error}</div>}

        <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 16 }}>
          <thead>
            <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
              <th style={{ padding: 10, fontSize: 13 }}>Code / Name</th>
              <th style={{ padding: 10, fontSize: 13 }}>Base confidence</th>
              <th style={{ padding: 10, fontSize: 13 }}>Enabled</th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r) => (
              <tr key={r.id} style={{ borderTop: "1px solid var(--border)" }}>
                <td style={{ padding: 10, fontSize: 13 }}>
                  <strong>{r.name}</strong> <span style={{ color: "var(--text-muted)", fontFamily: "monospace" }}>({r.code})</span>
                </td>
                <td style={{ padding: 10, fontSize: 13 }}>{r.base_confidence}</td>
                <td style={{ padding: 10, fontSize: 13 }}>{r.is_enabled ? "Yes" : "No"}</td>
              </tr>
            ))}
            {rules.length === 0 && (
              <tr><td colSpan={3} style={{ padding: 10, color: "var(--text-muted)", fontSize: 13 }}>No diagnostic rules yet.</td></tr>
            )}
          </tbody>
        </table>
      </Section>

      <Section title="Evaluate a rule against a machine">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Diagnostic rule</label>
            <select value={evalRuleId} onChange={(e) => setEvalRuleId(e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6, minWidth: 220 }}>
              <option value="">-- select --</option>
              {rules.map((r) => (<option key={r.id} value={r.id}>{r.name}</option>))}
            </select>
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Machine</label>
            <select value={evalMachineId} onChange={(e) => setEvalMachineId(e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6, minWidth: 220 }}>
              {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
            </select>
          </div>
          <button onClick={evaluate} style={{ padding: "8px 14px", background: "var(--surface-active)", color: "var(--text-primary)", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Evaluate now
          </button>
        </div>
        <p style={{ color: "var(--text-muted)", fontSize: 12, marginTop: 8 }}>
          Fails with a clear error if the machine has no currently-OPEN alert matching this rule&apos;s alert rule
          code -- a diagnostic is never raised without real matching evidence.
        </p>
      </Section>

      <Section title="Raised diagnostics">
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
              <th style={{ padding: 10, fontSize: 13 }}>Machine</th>
              <th style={{ padding: 10, fontSize: 13 }}>Rule</th>
              <th style={{ padding: 10, fontSize: 13 }}>Score</th>
              <th style={{ padding: 10, fontSize: 13 }}>Status</th>
              <th style={{ padding: 10, fontSize: 13 }}>Recurrent</th>
              <th style={{ padding: 10, fontSize: 13 }}></th>
            </tr>
          </thead>
          <tbody>
            {results.map((r) => {
              const band = BAND_COLOR[r.score_band] ?? BAND_COLOR.LOW;
              return (
                <Fragment key={r.id}>
                  <tr style={{ borderTop: "1px solid var(--border)" }}>
                    <td style={{ padding: 10, fontSize: 13 }}>{machineLabel(r.machine_id)}</td>
                    <td style={{ padding: 10, fontSize: 13 }}>{ruleLabel(r.diagnostic_rule_id)}</td>
                    <td style={{ padding: 10 }}>
                      <span style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, background: band.bg, color: band.fg }}>
                        {r.score.toFixed(1)} ({r.score_band})
                      </span>
                    </td>
                    <td style={{ padding: 10, fontSize: 13 }}>{r.status}</td>
                    <td style={{ padding: 10, fontSize: 13 }}>{r.is_recurrent ? `Yes (${r.occurrence_count_30d}x/30d)` : "No"}</td>
                    <td style={{ padding: 10, whiteSpace: "nowrap" }}>
                      {RESULT_NEXT_ACTION[r.status] && (
                        <button onClick={() => advanceResult(r)} style={{ background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12, marginRight: 6 }}>
                          {RESULT_NEXT_ACTION[r.status]}
                        </button>
                      )}
                      <button onClick={() => toggleExpand(r.id)} style={{ background: "none", border: "1px solid var(--border)", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}>
                        {expandedResult === r.id ? "Hide actions" : "Actions"}
                      </button>
                    </td>
                  </tr>
                  {expandedResult === r.id && (
                    <tr key={`${r.id}-actions`}>
                      <td colSpan={6} style={{ padding: "0 10px 16px", background: "var(--bg-elevated)" }}>
                        <div style={{ paddingTop: 10 }}>
                          <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
                            <input
                              value={actionDraft}
                              onChange={(e) => setActionDraft(e.target.value)}
                              placeholder="Add a follow-up action..."
                              style={{ flex: 1, padding: 6, border: "1px solid var(--border)", borderRadius: 6 }}
                            />
                            <button onClick={() => addAction(r.id)} style={{ padding: "6px 10px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontSize: 12 }}>
                              Add
                            </button>
                          </div>
                          {(actionsByResult[r.id] ?? []).map((act) => (
                            <div key={act.id} style={{ borderBottom: "1px solid var(--border)", padding: "6px 0", fontSize: 13, display: "flex", justifyContent: "space-between" }}>
                              <span style={{ textDecoration: act.status === "DONE" ? "line-through" : "none", color: act.status === "DONE" ? "var(--text-muted)" : "inherit" }}>
                                {act.description}
                              </span>
                              <button onClick={() => toggleActionDone(act.id, r.id, act.status)} style={{ background: "none", border: "1px solid var(--border)", borderRadius: 4, padding: "2px 8px", cursor: "pointer", fontSize: 11 }}>
                                {act.status === "DONE" ? "Reopen" : "Mark done"}
                              </button>
                            </div>
                          ))}
                          {(actionsByResult[r.id] ?? []).length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No follow-up actions yet.</p>}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {results.length === 0 && (
              <tr><td colSpan={6} style={{ padding: 10, color: "var(--text-muted)", fontSize: 13 }}>No diagnostics raised yet.</td></tr>
            )}
          </tbody>
        </table>
      </Section>
    </div>
  );
}
