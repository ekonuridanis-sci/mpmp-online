"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const CONFIDENCE_COLOR: Record<string, { bg: string; fg: string }> = {
  HIGH: { bg: "#ecfdf5", fg: "#047857" },
  MEDIUM: { bg: "#fffbeb", fg: "#92400e" },
  LOW: { bg: "#f1f5f9", fg: "#64748b" },
};
const TIER_OPTIONS = ["POTENTIAL", "AVOIDED"];

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "#fff", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px rgba(0,0,0,0.1)", marginBottom: 20 }}>
      <h2 style={{ fontSize: 15, fontWeight: 700, marginBottom: 2 }}>{title}</h2>
      {subtitle && <p style={{ fontSize: 12, color: "#94a3b8", marginBottom: 12 }}>{subtitle}</p>}
      {children}
    </div>
  );
}

export default function OpportunitiesPage() {
  const [machines, setMachines] = useState<any[]>([]);
  const [machineId, setMachineId] = useState("");
  const [opportunities, setOpportunities] = useState<any[]>([]);
  const [savings, setSavings] = useState<any[]>([]);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [detectMessage, setDetectMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [savingsOpportunityId, setSavingsOpportunityId] = useState("");
  const [savingsKpi, setSavingsKpi] = useState("");
  const [savingsTier, setSavingsTier] = useState("POTENTIAL");
  const [savingsValue, setSavingsValue] = useState("");
  const [savingsUnit, setSavingsUnit] = useState("");
  const [savingsPeriodPreset, setSavingsPeriodPreset] = useState("LAST_30_DAYS");
  const [evidenceDraft, setEvidenceDraft] = useState<Record<string, string>>({});

  const [recTitle, setRecTitle] = useState("");
  const [recDescription, setRecDescription] = useState("");
  const [recOpportunityId, setRecOpportunityId] = useState("");
  const [rejectReasonDraft, setRejectReasonDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    api.listMachines().then((ms) => {
      setMachines(ms);
      if (ms.length) setMachineId(ms[0].id);
    });
  }, []);

  function load(id: string) {
    if (!id) return;
    api.listOpportunities(id).then(setOpportunities).catch((e) => setError(e.message));
    api.listSavingsRecords(id).then(setSavings).catch((e) => setError(e.message));
    api.listRecommendations(id).then(setRecommendations).catch((e) => setError(e.message));
  }
  useEffect(() => { load(machineId); }, [machineId]);

  async function detect() {
    setBusy("detect");
    setError(null);
    setDetectMessage(null);
    try {
      const r = await api.detectOpportunities(machineId);
      setDetectMessage(r.message ?? `${r.opportunities?.length ?? 0} opportunity(ies) open`);
      load(machineId);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  async function dismiss(id: string) {
    const reason = window.prompt("Reason for dismissing this opportunity?") ?? "";
    setError(null);
    try {
      await api.dismissOpportunity(id, reason);
      load(machineId);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function createSavings() {
    setError(null);
    try {
      await api.createSavingsRecord(machineId, {
        opportunity_id: savingsOpportunityId || undefined,
        kpi_code: savingsKpi,
        tier: savingsTier,
        estimated_value: Number(savingsValue),
        unit: savingsUnit,
        period_preset: savingsPeriodPreset,
      });
      setSavingsOpportunityId("");
      setSavingsKpi("");
      setSavingsValue("");
      setSavingsUnit("");
      load(machineId);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function verify(id: string) {
    const evidence = evidenceDraft[id];
    if (!evidence || evidence.trim() === "") {
      setError("Evidence is required to verify a savings record");
      return;
    }
    setError(null);
    try {
      await api.verifySavingsRecord(id, evidence);
      load(machineId);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function createRecommendation() {
    setError(null);
    try {
      await api.createRecommendation(machineId, {
        opportunity_id: recOpportunityId || undefined,
        title: recTitle,
        description: recDescription,
      });
      setRecTitle("");
      setRecDescription("");
      setRecOpportunityId("");
      load(machineId);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function approve(id: string) {
    setError(null);
    try {
      await api.approveAnalyticsRecommendation(id);
      load(machineId);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function reject(id: string) {
    const reason = rejectReasonDraft[id];
    if (!reason || reason.trim() === "") {
      setError("A reason is required to reject a recommendation");
      return;
    }
    setError(null);
    try {
      await api.rejectAnalyticsRecommendation(id, reason);
      load(machineId);
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Opportunities, Savings & Recommendations</h1>
      <p style={{ color: "#64748b", fontSize: 13, marginBottom: 16 }}>
        Detection runs the active opportunity rules against this machine&apos;s last 30 days of real calculated KPI
        values. A savings record can only reach VERIFIED through the explicit Verify action with non-empty evidence --
        never silently, never twice.
      </p>

      <div style={{ background: "#fff", borderRadius: 10, padding: 16, marginBottom: 20, display: "flex", gap: 16, alignItems: "flex-end", boxShadow: "0 1px 3px rgba(0,0,0,0.1)" }}>
        <div>
          <label style={{ display: "block", fontSize: 12, marginBottom: 4 }}>Machine</label>
          <select value={machineId} onChange={(e) => setMachineId(e.target.value)} style={{ padding: 8, border: "1px solid #cbd5e1", borderRadius: 6 }}>
            {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
          </select>
        </div>
        <button onClick={detect} disabled={busy === "detect" || !machineId} style={{ padding: "8px 16px", background: "#2563eb", color: "#fff", border: "none", borderRadius: 6, fontSize: 13 }}>
          {busy === "detect" ? "Detecting..." : "Detect opportunities"}
        </button>
      </div>
      {detectMessage && <div style={{ color: "#334155", marginBottom: 12, fontSize: 13 }}>{detectMessage}</div>}
      {error && <div style={{ color: "#dc2626", marginBottom: 12, fontSize: 13 }}>{error}</div>}

      <Section title={`Opportunities (${opportunities.length})`}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "1px solid #e2e8f0", color: "#64748b" }}>
              <th style={{ padding: 8 }}>KPI</th>
              <th style={{ padding: 8 }}>Confidence</th>
              <th style={{ padding: 8 }}>Status</th>
              <th style={{ padding: 8 }}>Detected</th>
              <th style={{ padding: 8 }}>Details</th>
              <th style={{ padding: 8 }}></th>
            </tr>
          </thead>
          <tbody>
            {opportunities.map((o) => {
              const c = CONFIDENCE_COLOR[o.confidence] ?? CONFIDENCE_COLOR.LOW;
              return (
                <tr key={o.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                  <td style={{ padding: 8 }}>{o.kpi_code}</td>
                  <td style={{ padding: 8 }}><span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 999, background: c.bg, color: c.fg }}>{o.confidence}</span></td>
                  <td style={{ padding: 8 }}>{o.status}</td>
                  <td style={{ padding: 8 }}>{new Date(o.detected_at).toLocaleString()}</td>
                  <td style={{ padding: 8, fontSize: 12, color: "#64748b" }}>
                    {o.details?.effect_pct !== undefined ? `effect ${o.details.effect_pct.toFixed(1)}%, p=${o.details.p_value?.toFixed(3)}` : ""}
                  </td>
                  <td style={{ padding: 8 }}>
                    {o.status === "OPEN" && (
                      <button onClick={() => dismiss(o.id)} style={{ padding: "4px 10px", background: "#f1f5f9", color: "#334155", border: "none", borderRadius: 6, fontSize: 12 }}>Dismiss</button>
                    )}
                  </td>
                </tr>
              );
            })}
            {opportunities.length === 0 && (
              <tr><td colSpan={6} style={{ padding: 16, color: "#94a3b8", textAlign: "center" }}>No opportunities for this machine yet.</td></tr>
            )}
          </tbody>
        </table>
      </Section>

      <Section title="Savings ledger" subtitle="POTENTIAL or AVOIDED can be recorded directly; VERIFIED requires the Verify action below with evidence.">
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
          <select value={savingsOpportunityId} onChange={(e) => setSavingsOpportunityId(e.target.value)} style={{ padding: 8, border: "1px solid #cbd5e1", borderRadius: 6 }}>
            <option value="">(no linked opportunity)</option>
            {opportunities.map((o) => (<option key={o.id} value={o.id}>{o.kpi_code} -- {o.confidence}</option>))}
          </select>
          <input placeholder="kpi_code" value={savingsKpi} onChange={(e) => setSavingsKpi(e.target.value)} style={{ padding: 8, border: "1px solid #cbd5e1", borderRadius: 6, width: 220 }} />
          <select value={savingsTier} onChange={(e) => setSavingsTier(e.target.value)} style={{ padding: 8, border: "1px solid #cbd5e1", borderRadius: 6 }}>
            {TIER_OPTIONS.map((t) => (<option key={t} value={t}>{t}</option>))}
          </select>
          <input placeholder="estimated value" value={savingsValue} onChange={(e) => setSavingsValue(e.target.value)} style={{ padding: 8, border: "1px solid #cbd5e1", borderRadius: 6, width: 130 }} />
          <input placeholder="unit" value={savingsUnit} onChange={(e) => setSavingsUnit(e.target.value)} style={{ padding: 8, border: "1px solid #cbd5e1", borderRadius: 6, width: 100 }} />
          <select value={savingsPeriodPreset} onChange={(e) => setSavingsPeriodPreset(e.target.value)} style={{ padding: 8, border: "1px solid #cbd5e1", borderRadius: 6 }}>
            <option value="LAST_7_DAYS">Last 7 days</option>
            <option value="LAST_30_DAYS">Last 30 days</option>
            <option value="LAST_90_DAYS">Last 90 days</option>
            <option value="MONTH_TO_DATE">Month to date</option>
            <option value="QUARTER_TO_DATE">Quarter to date</option>
            <option value="YEAR_TO_DATE">Year to date</option>
          </select>
          <button onClick={createSavings} style={{ padding: "8px 16px", background: "#2563eb", color: "#fff", border: "none", borderRadius: 6, fontSize: 13 }}>Add record</button>
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "1px solid #e2e8f0", color: "#64748b" }}>
              <th style={{ padding: 8 }}>KPI</th>
              <th style={{ padding: 8 }}>Tier</th>
              <th style={{ padding: 8 }}>Value</th>
              <th style={{ padding: 8 }}>Evidence / Verify</th>
            </tr>
          </thead>
          <tbody>
            {savings.map((s) => (
              <tr key={s.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                <td style={{ padding: 8 }}>{s.kpi_code}</td>
                <td style={{ padding: 8 }}>
                  <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 999, background: s.tier === "VERIFIED" ? "#ecfdf5" : "#f1f5f9", color: s.tier === "VERIFIED" ? "#047857" : "#64748b" }}>{s.tier}</span>
                </td>
                <td style={{ padding: 8 }}>{s.estimated_value} {s.unit}</td>
                <td style={{ padding: 8 }}>
                  {s.tier === "VERIFIED" ? (
                    <span style={{ fontSize: 12, color: "#64748b" }}>{s.evidence}</span>
                  ) : (
                    <div style={{ display: "flex", gap: 6 }}>
                      <input
                        placeholder="evidence"
                        value={evidenceDraft[s.id] ?? ""}
                        onChange={(e) => setEvidenceDraft((d) => ({ ...d, [s.id]: e.target.value }))}
                        style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6, fontSize: 12, width: 180 }}
                      />
                      <button onClick={() => verify(s.id)} style={{ padding: "4px 10px", background: "#047857", color: "#fff", border: "none", borderRadius: 6, fontSize: 12 }}>Verify</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {savings.length === 0 && (
              <tr><td colSpan={4} style={{ padding: 16, color: "#94a3b8", textAlign: "center" }}>No savings records yet.</td></tr>
            )}
          </tbody>
        </table>
      </Section>

      <Section title="Optimization recommendations">
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
          <select value={recOpportunityId} onChange={(e) => setRecOpportunityId(e.target.value)} style={{ padding: 8, border: "1px solid #cbd5e1", borderRadius: 6 }}>
            <option value="">(no linked opportunity)</option>
            {opportunities.map((o) => (<option key={o.id} value={o.id}>{o.kpi_code} -- {o.confidence}</option>))}
          </select>
          <input placeholder="title" value={recTitle} onChange={(e) => setRecTitle(e.target.value)} style={{ padding: 8, border: "1px solid #cbd5e1", borderRadius: 6, width: 220 }} />
          <input placeholder="description" value={recDescription} onChange={(e) => setRecDescription(e.target.value)} style={{ padding: 8, border: "1px solid #cbd5e1", borderRadius: 6, width: 280 }} />
          <button onClick={createRecommendation} style={{ padding: "8px 16px", background: "#2563eb", color: "#fff", border: "none", borderRadius: 6, fontSize: 13 }}>Propose</button>
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "1px solid #e2e8f0", color: "#64748b" }}>
              <th style={{ padding: 8 }}>Title</th>
              <th style={{ padding: 8 }}>Status</th>
              <th style={{ padding: 8 }}></th>
            </tr>
          </thead>
          <tbody>
            {recommendations.map((r) => (
              <tr key={r.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                <td style={{ padding: 8 }}>{r.title}<div style={{ fontSize: 11, color: "#94a3b8" }}>{r.description}</div></td>
                <td style={{ padding: 8 }}>{r.status}{r.review_reason ? ` -- ${r.review_reason}` : ""}</td>
                <td style={{ padding: 8 }}>
                  {r.status === "PROPOSED" && (
                    <div style={{ display: "flex", gap: 6 }}>
                      <button onClick={() => approve(r.id)} style={{ padding: "4px 10px", background: "#047857", color: "#fff", border: "none", borderRadius: 6, fontSize: 12 }}>Approve</button>
                      <input
                        placeholder="reject reason"
                        value={rejectReasonDraft[r.id] ?? ""}
                        onChange={(e) => setRejectReasonDraft((d) => ({ ...d, [r.id]: e.target.value }))}
                        style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6, fontSize: 12, width: 140 }}
                      />
                      <button onClick={() => reject(r.id)} style={{ padding: "4px 10px", background: "#dc2626", color: "#fff", border: "none", borderRadius: 6, fontSize: 12 }}>Reject</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {recommendations.length === 0 && (
              <tr><td colSpan={3} style={{ padding: 16, color: "#94a3b8", textAlign: "center" }}>No recommendations yet.</td></tr>
            )}
          </tbody>
        </table>
      </Section>
    </div>
  );
}
