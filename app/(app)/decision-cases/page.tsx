"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const STATUSES = ["DRAFT", "DATA_REQUESTED", "UNDER_REVIEW", "APPROVED", "REJECTED", "DEFERRED", "SUPERSEDED", "IMPLEMENTED", "CLOSED"];
const ACTION_TYPES = ["WORK_ORDER", "MAINTENANCE_REQUEST", "INSPECTION", "CALIBRATION", "ENGINEERING_TASK", "OPERATIONAL_REVIEW", "DATA_CORRECTION", "MONITORING_TASK"];
const EVIDENCE_TYPES = ["ALERT", "DIAGNOSTIC_RESULT", "FAILURE_EVENT", "ANALYTICS_RESULT", "ANALYTICS_OPPORTUNITY", "MEASUREMENT", "MANUAL_NOTE"];
// Mirrors lib/server/decision-helpers.ts's own CASE_DECIDE_TRANSITIONS --
// duplicated here only as the set of button labels to offer; the server is
// the one place that actually enforces which decide-action is legal.
const DECIDE_TRANSITIONS: Record<string, string[]> = {
  UNDER_REVIEW: ["APPROVE", "REJECT", "DEFER", "REQUEST_DATA", "SUPERSEDE"],
  DEFERRED: ["SUPERSEDE"],
  REJECTED: ["SUPERSEDE"],
  APPROVED: ["SUPERSEDE"],
};
const EDITABLE_STATUSES = new Set(["DRAFT", "DATA_REQUESTED"]);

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

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; color: string }> = {
    DRAFT: { bg: "var(--surface-hover)", color: "var(--text-secondary)" },
    DATA_REQUESTED: { bg: "var(--warning-bg)", color: "var(--warning)" },
    UNDER_REVIEW: { bg: "var(--info-bg)", color: "var(--info)" },
    APPROVED: { bg: "var(--success-bg)", color: "var(--success)" },
    REJECTED: { bg: "var(--error-bg)", color: "var(--error)" },
    DEFERRED: { bg: "var(--warning-bg)", color: "var(--warning)" },
    SUPERSEDED: { bg: "var(--surface-hover)", color: "var(--text-muted)" },
    IMPLEMENTED: { bg: "var(--success-bg)", color: "var(--success)" },
    CLOSED: { bg: "var(--surface-hover)", color: "var(--text-secondary)" },
  };
  const c = map[status] ?? map.DRAFT;
  return <span style={{ fontSize: 11, padding: "2px 6px", borderRadius: 999, background: c.bg, color: c.color, fontWeight: 700 }}>{status}</span>;
}

export default function DecisionCasesPage() {
  const [machines, setMachines] = useState<any[]>([]);
  const [issues, setIssues] = useState<any[]>([]);
  const [cases, setCases] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [machineFilter, setMachineFilter] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const [newMachine, setNewMachine] = useState("");
  const [newIssue, setNewIssue] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");

  const [detail, setDetail] = useState<any>(null);
  const [tradeoff, setTradeoff] = useState<any[] | null>(null);
  const [recommendations, setRecommendations] = useState<any[] | null>(null);
  const [timeline, setTimeline] = useState<any | null>(null);

  const [evType, setEvType] = useState("MANUAL_NOTE");
  const [evSourceId, setEvSourceId] = useState("");
  const [evSummary, setEvSummary] = useState("");

  const [optTitle, setOptTitle] = useState("");
  const [optActionType, setOptActionType] = useState("WORK_ORDER");
  const [optCost, setOptCost] = useState("");
  const [optDuration, setOptDuration] = useState("");

  const [simOptionId, setSimOptionId] = useState("");
  const [simKpi, setSimKpi] = useState("BOILER_DIRECT_EFFICIENCY");
  const [simEstimateOnly, setSimEstimateOnly] = useState(false);
  const [simBaseline, setSimBaseline] = useState("");
  const [simHypothetical, setSimHypothetical] = useState("");

  const [decideOption, setDecideOption] = useState("");
  const [decideNote, setDecideNote] = useState("");

  const [verification, setVerification] = useState<any>(null);
  const [effectiveness, setEffectiveness] = useState<any>(null);
  const [verifyKpi, setVerifyKpi] = useState("BOILER_DIRECT_EFFICIENCY");
  const [verifyDirection, setVerifyDirection] = useState<"HIGHER_IS_BETTER" | "LOWER_IS_BETTER">("HIGHER_IS_BETTER");
  const [feedbackList, setFeedbackList] = useState<any[] | null>(null);
  const [feedbackText, setFeedbackText] = useState("");
  const [feedbackRating, setFeedbackRating] = useState("");

  function loadCases() {
    api.listDecisionCases({ status: statusFilter || undefined, machine_id: machineFilter || undefined }).then(setCases).catch((e) => setError(e.message));
  }

  useEffect(() => {
    api.listMachines().then(setMachines);
    api.listOperationalIssues({}).then(setIssues).catch(() => {});
  }, []);

  useEffect(loadCases, [statusFilter, machineFilter]);

  function flash(msg: string) { setInfo(msg); setError(null); }
  function fail(e: any) { setError(e.message ?? String(e)); setInfo(null); }

  async function createCase() {
    try {
      await api.createDecisionCase({ machine_id: newMachine || undefined, operational_issue_id: newIssue || undefined, title: newTitle, description: newDescription || undefined });
      setNewTitle(""); setNewDescription(""); setNewIssue("");
      loadCases();
      flash("Decision case opened.");
    } catch (e: any) { fail(e); }
  }

  async function openDetail(id: string) {
    try {
      const d = await api.getDecisionCase(id);
      setDetail(d);
      setTradeoff(null); setRecommendations(null); setTimeline(null);
      setVerification(null); setEffectiveness(null); setFeedbackList(null);
    } catch (e: any) { fail(e); }
  }

  async function refreshDetail() {
    if (!detail) return;
    const d = await api.getDecisionCase(detail.id);
    setDetail(d);
    loadCases();
  }

  async function addEvidence() {
    if (!detail) return;
    try {
      await api.addDecisionEvidence(detail.id, { evidence_type: evType, source_id: evSourceId || undefined, summary: evSummary });
      setEvSourceId(""); setEvSummary("");
      await refreshDetail();
      flash("Evidence added.");
    } catch (e: any) { fail(e); }
  }

  async function addOption() {
    if (!detail) return;
    try {
      await api.addDecisionOption(detail.id, {
        title: optTitle, action_type: optActionType,
        estimated_cost: optCost ? Number(optCost) : undefined,
        estimated_duration_hours: optDuration ? Number(optDuration) : undefined,
      });
      setOptTitle(""); setOptCost(""); setOptDuration("");
      await refreshDetail();
      flash("Option added.");
    } catch (e: any) { fail(e); }
  }

  async function runSimulation() {
    if (!detail || !simOptionId) return;
    try {
      if (simEstimateOnly) {
        await api.simulateDecisionOption(detail.id, simOptionId, {
          kpi_code: simKpi, is_estimate_only: true,
          baseline_value: simBaseline ? Number(simBaseline) : undefined,
          hypothetical_value: simHypothetical ? Number(simHypothetical) : undefined,
        });
      } else {
        await api.simulateDecisionOption(detail.id, simOptionId, { kpi_code: simKpi, overrides: {} });
      }
      await refreshDetail();
      flash("Simulation recorded.");
    } catch (e: any) { fail(e); }
  }

  async function loadTradeoff() {
    if (!detail) return;
    try { setTradeoff(await api.getDecisionTradeoff(detail.id)); } catch (e: any) { fail(e); }
  }
  async function loadRecommendations() {
    if (!detail) return;
    try { setRecommendations(await api.getDecisionRecommendations(detail.id)); } catch (e: any) { fail(e); }
  }
  async function loadTimeline() {
    if (!detail) return;
    try { setTimeline(await api.getDecisionTimeline(detail.id)); } catch (e: any) { fail(e); }
  }

  async function submitCase() {
    if (!detail) return;
    try { await api.submitDecisionCase(detail.id); await refreshDetail(); flash("Submitted for review."); } catch (e: any) { fail(e); }
  }

  async function decide(action: string) {
    if (!detail) return;
    try {
      await api.decideDecisionCase(detail.id, { action, selected_option_id: action === "APPROVE" ? decideOption || undefined : undefined, notes: decideNote || undefined });
      setDecideNote("");
      await refreshDetail();
      flash(`Decision recorded: ${action}.`);
    } catch (e: any) { fail(e); }
  }

  async function createAction() {
    if (!detail) return;
    try { await api.createDecisionAction(detail.id); await refreshDetail(); flash("Decision action created."); } catch (e: any) { fail(e); }
  }

  async function updateActionStatus(actionId: string, status: string) {
    if (!detail) return;
    try { await api.updateDecisionActionStatus(detail.id, actionId, status); await refreshDetail(); } catch (e: any) { fail(e); }
  }

  async function closeCase() {
    if (!detail) return;
    try { await api.closeDecisionCase(detail.id); await refreshDetail(); flash("Case closed."); } catch (e: any) { fail(e); }
  }

  async function runVerify() {
    if (!detail) return;
    try {
      const result = await api.verifyDecisionCase(detail.id, { kpi_code: verifyKpi, direction: verifyDirection });
      setVerification(result.verification);
      setEffectiveness(result.effectiveness);
      flash(`Verification recorded: ${result.verification.result}.`);
    } catch (e: any) { fail(e); }
  }
  async function loadVerification() {
    if (!detail) return;
    try {
      setVerification(await api.getDecisionVerification(detail.id));
      setEffectiveness(await api.getDecisionEffectiveness(detail.id));
    } catch (e: any) { fail(e); }
  }
  async function loadFeedback() {
    if (!detail) return;
    try { setFeedbackList(await api.listDecisionFeedback(detail.id)); } catch (e: any) { fail(e); }
  }
  async function submitFeedback() {
    if (!detail || !feedbackText) return;
    try {
      await api.addDecisionFeedback(detail.id, { feedback_text: feedbackText, usefulness_rating: feedbackRating ? Number(feedbackRating) : undefined });
      setFeedbackText(""); setFeedbackRating("");
      await loadFeedback();
      flash("Feedback recorded (informational only -- never affects recommendations).");
    } catch (e: any) { fail(e); }
  }

  const machineLabel = (id: string) => { const m = machines.find((x) => x.id === id); return m ? `${m.code} -- ${m.name}` : id?.slice(0, 8); };

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Decision Cases</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        Decision Support only, never Automatic Control -- nothing here executes or dispatches anything by itself.
        Every option only ever leads to a real Work Order / Maintenance Request after an explicit human Approve
        decision below. Trade-off and Recommendation confidence are always computed fresh and never name a
        &ldquo;best&rdquo; option -- confidence reflects evidence quality only, not a predicted chance of success.
      </p>
      {error && <div style={{ color: "var(--error)", marginBottom: 12, fontSize: 13 }}>{error}</div>}
      {info && <div style={{ color: "var(--success)", marginBottom: 12, fontSize: 13 }}>{info}</div>}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        <Section title="Open a decision case">
          <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
            <select value={newMachine} onChange={(e) => setNewMachine(e.target.value)} style={{ ...inputStyle, width: 200 }}>
              <option value="">-- machine (or pick an issue) --</option>
              {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
            </select>
            <select value={newIssue} onChange={(e) => setNewIssue(e.target.value)} style={{ ...inputStyle, width: 220 }}>
              <option value="">-- link an Operational Issue (optional) --</option>
              {issues.map((i) => (<option key={i.id} value={i.id}>{i.title}</option>))}
            </select>
          </div>
          <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Title" style={{ ...inputStyle, width: "100%", marginBottom: 8 }} />
          <textarea value={newDescription} onChange={(e) => setNewDescription(e.target.value)} placeholder="Description (optional)" style={{ ...inputStyle, width: "100%", marginBottom: 8, minHeight: 50 }} />
          <button onClick={createCase} style={btnStyle} disabled={!newTitle || (!newMachine && !newIssue)}>Open case</button>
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

      <Section title="Cases">
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", color: "var(--text-muted)" }}>
              <th style={{ padding: "4px 0" }}>Title</th>
              <th>Machine</th>
              <th>Status</th>
              <th>Opened</th>
            </tr>
          </thead>
          <tbody>
            {cases.map((c) => (
              <tr key={c.id} style={{ borderTop: "1px solid var(--border)", cursor: "pointer" }} onClick={() => openDetail(c.id)}>
                <td style={{ padding: "6px 0" }}>{c.title}</td>
                <td style={{ color: "var(--text-muted)" }}>{machineLabel(c.machine_id)}</td>
                <td><StatusBadge status={c.status} /></td>
                <td style={{ color: "var(--text-muted)" }}>{new Date(c.created_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {cases.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13, marginTop: 8 }}>No decision cases match these filters.</p>}
      </Section>

      {detail && (
        <Section title={`Case: ${detail.title}`}>
          <div style={{ display: "flex", gap: 16, fontSize: 12, color: "var(--text-muted)", marginBottom: 16, alignItems: "center" }}>
            <span>Status: <StatusBadge status={detail.status} /></span>
            <span>Machine: {machineLabel(detail.machine_id)}</span>
            {detail.operational_issue_id && <span>Linked issue: {detail.operational_issue_id.slice(0, 8)}</span>}
          </div>
          <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 16 }}>{detail.description ?? "No description."}</p>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
            <div>
              <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Evidence ({detail.evidence.length})</h3>
              {detail.evidence.map((e: any) => (
                <div key={e.id} style={{ fontSize: 12, color: "var(--text-secondary)", borderBottom: "1px solid var(--border)", padding: "4px 0" }}>
                  <strong>{e.evidence_type}</strong>{e.source_id && ` (${e.source_id.slice(0, 8)})`}: {e.summary}
                </div>
              ))}
              {EDITABLE_STATUSES.has(detail.status) && (
                <div style={{ marginTop: 8, display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <select value={evType} onChange={(e) => setEvType(e.target.value)} style={inputStyle}>
                    {EVIDENCE_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
                  </select>
                  {evType !== "MANUAL_NOTE" && (
                    <input value={evSourceId} onChange={(e) => setEvSourceId(e.target.value)} placeholder="source id (uuid)" style={{ ...inputStyle, width: 160 }} />
                  )}
                  <input value={evSummary} onChange={(e) => setEvSummary(e.target.value)} placeholder="Summary" style={{ ...inputStyle, flex: 1, minWidth: 140 }} />
                  <button onClick={addEvidence} style={ghostBtnStyle} disabled={!evSummary}>Add evidence</button>
                </div>
              )}
            </div>

            <div>
              <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Options ({detail.options.length})</h3>
              {detail.options.map((o: any) => (
                <div key={o.id} style={{ fontSize: 12, color: "var(--text-secondary)", borderBottom: "1px solid var(--border)", padding: "6px 0" }}>
                  <strong>{o.title}</strong> -- {o.action_type}
                  {o.estimated_cost !== null && ` -- est. cost ${o.estimated_cost}`}
                  {o.simulations.length > 0 && (
                    <div style={{ color: "var(--text-muted)" }}>
                      Latest simulation: {o.simulations[0].kpi_code} {o.simulations[0].is_estimate_only ? "(estimate only)" : "(real what-if run)"} -- delta {o.simulations[0].delta ?? "N/A"}
                    </div>
                  )}
                </div>
              ))}
              {EDITABLE_STATUSES.has(detail.status) && (
                <div style={{ marginTop: 8, display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <input value={optTitle} onChange={(e) => setOptTitle(e.target.value)} placeholder="Option title" style={{ ...inputStyle, flex: 1, minWidth: 120 }} />
                  <select value={optActionType} onChange={(e) => setOptActionType(e.target.value)} style={inputStyle}>
                    {ACTION_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
                  </select>
                  <input value={optCost} onChange={(e) => setOptCost(e.target.value)} placeholder="Est. cost" type="number" style={{ ...inputStyle, width: 90 }} />
                  <input value={optDuration} onChange={(e) => setOptDuration(e.target.value)} placeholder="Est. hours" type="number" style={{ ...inputStyle, width: 90 }} />
                  <button onClick={addOption} style={ghostBtnStyle} disabled={!optTitle}>Add option</button>
                </div>
              )}
            </div>
          </div>

          {EDITABLE_STATUSES.has(detail.status) && detail.options.length > 0 && (
            <div style={{ marginTop: 16, padding: 12, background: "var(--bg-elevated)", borderRadius: 8 }}>
              <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Run a simulation on an option</h3>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                <select value={simOptionId} onChange={(e) => setSimOptionId(e.target.value)} style={inputStyle}>
                  <option value="">-- option --</option>
                  {detail.options.map((o: any) => (<option key={o.id} value={o.id}>{o.title}</option>))}
                </select>
                <input value={simKpi} onChange={(e) => setSimKpi(e.target.value)} placeholder="KPI code" style={{ ...inputStyle, width: 220 }} />
                <label style={{ fontSize: 12, display: "flex", gap: 4, alignItems: "center" }}>
                  <input type="checkbox" checked={simEstimateOnly} onChange={(e) => setSimEstimateOnly(e.target.checked)} />
                  Estimate only (no machine data to simulate against)
                </label>
                {simEstimateOnly && (
                  <>
                    <input value={simBaseline} onChange={(e) => setSimBaseline(e.target.value)} placeholder="Baseline value" type="number" style={{ ...inputStyle, width: 110 }} />
                    <input value={simHypothetical} onChange={(e) => setSimHypothetical(e.target.value)} placeholder="Hypothetical value" type="number" style={{ ...inputStyle, width: 130 }} />
                  </>
                )}
                <button onClick={runSimulation} style={ghostBtnStyle} disabled={!simOptionId || !simKpi}>Run simulation</button>
              </div>
              {!simEstimateOnly && (
                <p style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 6 }}>
                  A real (non-estimate) run reuses this machine&apos;s latest calculated batch as-is with no overrides from this quick form --
                  use the What-If page for hypothetical parameter overrides, then record the result here as an estimate.
                </p>
              )}
            </div>
          )}

          <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
            <button onClick={loadTradeoff} style={ghostBtnStyle}>Load trade-off</button>
            <button onClick={loadRecommendations} style={ghostBtnStyle}>Load recommendations</button>
            <button onClick={loadTimeline} style={ghostBtnStyle}>Load timeline</button>
            {EDITABLE_STATUSES.has(detail.status) && (
              <button onClick={submitCase} style={btnStyle} disabled={detail.options.length === 0}>Submit for review</button>
            )}
            {detail.status === "IMPLEMENTED" && <button onClick={closeCase} style={btnStyle}>Close case</button>}
          </div>

          {tradeoff && (
            <div style={{ marginTop: 16 }}>
              <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Trade-off (side-by-side only -- no best option is ever named)</h3>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <thead><tr style={{ textAlign: "left", color: "var(--text-muted)" }}><th>Option</th><th>Type</th><th>Cost</th><th>Hours</th><th>Latest sim delta</th></tr></thead>
                <tbody>
                  {tradeoff.map((t) => (
                    <tr key={t.option_id} style={{ borderTop: "1px solid var(--border)" }}>
                      <td style={{ padding: "4px 0" }}>{t.title}</td>
                      <td>{t.action_type}</td>
                      <td>{t.estimated_cost ?? "N/A"}</td>
                      <td>{t.estimated_duration_hours ?? "N/A"}</td>
                      <td>{t.latest_simulation ? `${t.latest_simulation.delta ?? "N/A"} (${t.latest_simulation.kpi_code})` : "no simulation yet"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {recommendations && (
            <div style={{ marginTop: 16 }}>
              <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Recommendations (evidence-quality confidence only)</h3>
              {recommendations.map((r) => (
                <div key={r.option_id} style={{ fontSize: 12, color: "var(--text-secondary)", borderBottom: "1px solid var(--border)", padding: "4px 0" }}>
                  <strong>{r.title}</strong> -- confidence {r.confidence}%<br /><span style={{ color: "var(--text-muted)" }}>{r.rationale}</span>
                </div>
              ))}
            </div>
          )}

          {(DECIDE_TRANSITIONS[detail.status] ?? []).length > 0 && (
            <div style={{ marginTop: 16, padding: 12, background: "var(--bg-elevated)", borderRadius: 8 }}>
              <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Decide (requires decision_case.approve; separation-of-duty applies to Approve)</h3>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                {DECIDE_TRANSITIONS[detail.status].includes("APPROVE") && (
                  <select value={decideOption} onChange={(e) => setDecideOption(e.target.value)} style={inputStyle}>
                    <option value="">-- option to approve --</option>
                    {detail.options.map((o: any) => (<option key={o.id} value={o.id}>{o.title}</option>))}
                  </select>
                )}
                <input value={decideNote} onChange={(e) => setDecideNote(e.target.value)} placeholder="Note (optional)" style={{ ...inputStyle, width: 200 }} />
                {DECIDE_TRANSITIONS[detail.status].map((a) => (
                  <button key={a} onClick={() => decide(a)} style={btnStyle} disabled={a === "APPROVE" && !decideOption}>{a}</button>
                ))}
              </div>
            </div>
          )}

          {detail.status === "APPROVED" && detail.actions.length === 0 && (
            <div style={{ marginTop: 16 }}>
              <button onClick={createAction} style={btnStyle}>Create Decision Action for the approved option</button>
            </div>
          )}

          {detail.actions.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Actions</h3>
              {detail.actions.map((a: any) => (
                <div key={a.id} style={{ fontSize: 12, color: "var(--text-secondary)", borderBottom: "1px solid var(--border)", padding: "6px 0", display: "flex", gap: 8, alignItems: "center" }}>
                  <strong>{a.action_type}</strong> -- {a.status}
                  {a.work_order_id && <span style={{ color: "var(--text-muted)" }}>(work order {a.work_order_id.slice(0, 8)} -- track it on the Work Orders page)</span>}
                  {a.maintenance_request_id && <span style={{ color: "var(--text-muted)" }}>(maintenance request {a.maintenance_request_id.slice(0, 8)} -- track it on the Maintenance page)</span>}
                  {!a.work_order_id && !a.maintenance_request_id && a.status !== "CANCELLED" && (
                    <>
                      {a.status === "PENDING" && <button onClick={() => updateActionStatus(a.id, "DISPATCHED")} style={ghostBtnStyle}>Dispatch</button>}
                      {(a.status === "PENDING" || a.status === "DISPATCHED") && <button onClick={() => updateActionStatus(a.id, "COMPLETED")} style={ghostBtnStyle}>Complete</button>}
                      <button onClick={() => updateActionStatus(a.id, "CANCELLED")} style={ghostBtnStyle}>Cancel</button>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}

          {(detail.status === "IMPLEMENTED" || detail.status === "CLOSED") && (
            <div style={{ marginTop: 16, padding: 12, background: "var(--bg-elevated)", borderRadius: 8 }}>
              <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Verify outcome (requires decision_case.verify)</h3>
              <p style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 8 }}>
                Compares a real calculated KPI before vs. after the Decision Action&apos;s real completion. This is an
                observation, never proof of causation -- see the narrative below for the exact hedged wording.
              </p>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                <input value={verifyKpi} onChange={(e) => setVerifyKpi(e.target.value)} placeholder="KPI code" style={{ ...inputStyle, width: 220 }} />
                <select value={verifyDirection} onChange={(e) => setVerifyDirection(e.target.value as any)} style={inputStyle}>
                  <option value="HIGHER_IS_BETTER">Higher is better</option>
                  <option value="LOWER_IS_BETTER">Lower is better</option>
                </select>
                <button onClick={runVerify} style={btnStyle}>Run verification</button>
                <button onClick={loadVerification} style={ghostBtnStyle}>Load latest verification</button>
              </div>
              {verification && (
                <div style={{ marginTop: 12, fontSize: 12, color: "var(--text-secondary)" }}>
                  <strong>Result: {verification.result}</strong> -- {verification.kpi_code}: {verification.before_value ?? "N/A"} ({verification.before_points} pts) before,{" "}
                  {verification.after_value ?? "N/A"} ({verification.after_points} pts) after. Absolute change: {verification.absolute_change ?? "N/A"}
                  {verification.relative_pct_change !== null && `, ${verification.relative_pct_change}% relative`}.
                  <p style={{ color: "var(--text-muted)", marginTop: 4 }}>{verification.narrative}</p>
                </div>
              )}
              {effectiveness && (
                <div style={{ marginTop: 12, fontSize: 12, color: "var(--text-secondary)" }}>
                  <strong>Effectiveness</strong>
                  <ul style={{ marginTop: 4, paddingLeft: 18 }}>
                    <li>Production impact: {effectiveness.production_impact.available ? effectiveness.production_impact.value : "NOT AVAILABLE"} -- {effectiveness.production_impact.message}</li>
                    <li>Maintenance impact: {effectiveness.maintenance_impact.available ? effectiveness.maintenance_impact.value : "NOT AVAILABLE"} -- {effectiveness.maintenance_impact.message}</li>
                    <li style={{ color: "var(--text-muted)" }}>Energy impact: NOT AVAILABLE -- {effectiveness.energy_impact.message}</li>
                    <li style={{ color: "var(--text-muted)" }}>Emission impact: NOT AVAILABLE -- {effectiveness.emission_impact.message}</li>
                  </ul>
                </div>
              )}
            </div>
          )}

          <div style={{ marginTop: 16, padding: 12, background: "var(--bg-elevated)", borderRadius: 8 }}>
            <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Feedback (informational only -- never changes a recommendation)</h3>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
              <input value={feedbackText} onChange={(e) => setFeedbackText(e.target.value)} placeholder="Feedback" style={{ ...inputStyle, flex: 1, minWidth: 160 }} />
              <input value={feedbackRating} onChange={(e) => setFeedbackRating(e.target.value)} placeholder="Usefulness 1-5" type="number" min={1} max={5} style={{ ...inputStyle, width: 120 }} />
              <button onClick={submitFeedback} style={ghostBtnStyle} disabled={!feedbackText}>Add feedback</button>
              <button onClick={loadFeedback} style={ghostBtnStyle}>Load feedback</button>
            </div>
            {feedbackList && feedbackList.map((f) => (
              <div key={f.id} style={{ fontSize: 12, color: "var(--text-secondary)", borderBottom: "1px solid var(--border)", padding: "4px 0" }}>
                {f.feedback_text}{f.usefulness_rating !== null && ` (usefulness: ${f.usefulness_rating}/5)`}
              </div>
            ))}
            {feedbackList && feedbackList.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 12 }}>No feedback yet.</p>}
          </div>

          {timeline && (
            <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
              <div>
                <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Status history</h3>
                {timeline.status_history.map((h: any) => (
                  <div key={h.id} style={{ fontSize: 12, color: "var(--text-secondary)", borderBottom: "1px solid var(--border)", padding: "4px 0" }}>
                    {h.from_status ?? "(created)"} -&gt; <strong>{h.to_status}</strong> -- {new Date(h.changed_at).toLocaleString()}
                    {h.note && <div style={{ color: "var(--text-muted)" }}>{h.note}</div>}
                  </div>
                ))}
              </div>
              <div>
                <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Approvals</h3>
                {timeline.approvals.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 12 }}>No decisions recorded yet.</p>}
                {timeline.approvals.map((a: any) => (
                  <div key={a.id} style={{ fontSize: 12, color: "var(--text-secondary)", borderBottom: "1px solid var(--border)", padding: "4px 0" }}>
                    <strong>{a.action}</strong> by {a.decided_by?.slice(0, 8)} -- {new Date(a.decided_at).toLocaleString()}
                    {a.notes && <div style={{ color: "var(--text-muted)" }}>{a.notes}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </Section>
      )}
    </div>
  );
}
