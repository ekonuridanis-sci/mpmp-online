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

export default function OpportunityRulesPage() {
  const [rules, setRules] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [ruleCode, setRuleCode] = useState("");
  const [ruleName, setRuleName] = useState("");
  const [description, setDescription] = useState("");
  const [kpiCode, setKpiCode] = useState(KPI_CODES[0]);
  const [direction, setDirection] = useState("HIGHER_IS_BETTER");
  const [thresholdValue, setThresholdValue] = useState("");
  const [minEffectPct, setMinEffectPct] = useState("5");

  function load() {
    api.listOpportunityRules().then(setRules).catch((e) => setError(e.message));
  }
  useEffect(load, []);

  function resetForm() {
    setEditingId(null);
    setRuleCode("");
    setRuleName("");
    setDescription("");
    setKpiCode(KPI_CODES[0]);
    setDirection("HIGHER_IS_BETTER");
    setThresholdValue("");
    setMinEffectPct("5");
  }

  function startEdit(r: any) {
    setEditingId(r.id);
    setRuleCode(r.rule_code);
    setRuleName(r.rule_name);
    setDescription(r.description ?? "");
    setKpiCode(r.kpi_code);
    setDirection(r.direction);
    setThresholdValue(String(r.threshold_value));
    setMinEffectPct(String(r.min_effect_pct));
  }

  async function submit() {
    setError(null);
    const body = {
      rule_code: ruleCode,
      rule_name: ruleName,
      description,
      kpi_code: kpiCode,
      direction,
      threshold_value: Number(thresholdValue),
      min_effect_pct: Number(minEffectPct),
    };
    try {
      if (editingId) {
        await api.updateOpportunityRule(editingId, body);
      } else {
        await api.createOpportunityRule(body);
      }
      resetForm();
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function toggle(r: any) {
    setError(null);
    try {
      await api.setOpportunityRuleEnabled(r.id, r.status !== "ACTIVE");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Opportunity Rules</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        Rules that drive automatic opportunity detection. Editing a rule never changes it in place -- it creates a new
        version and marks the prior one superseded, so past detections keep pointing at the exact rule that produced
        them.
      </p>
      {error && <div style={{ color: "var(--error)", marginBottom: 12, fontSize: 13 }}>{error}</div>}

      <Section title={editingId ? "Edit rule (creates a new version)" : "New rule"}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
          <input placeholder="rule_code" value={ruleCode} onChange={(e) => setRuleCode(e.target.value)} disabled={!!editingId} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6, width: 160 }} />
          <input placeholder="rule name" value={ruleName} onChange={(e) => setRuleName(e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6, width: 220 }} />
          <select value={kpiCode} onChange={(e) => setKpiCode(e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6 }}>
            {KPI_CODES.map((k) => (<option key={k} value={k}>{k}</option>))}
          </select>
          <select value={direction} onChange={(e) => setDirection(e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6 }}>
            <option value="HIGHER_IS_BETTER">Higher is better (breach = too high)</option>
            <option value="LOWER_IS_BETTER">Lower is better (breach = too low)</option>
          </select>
          <input placeholder="threshold value" value={thresholdValue} onChange={(e) => setThresholdValue(e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6, width: 130 }} />
          <input placeholder="min effect %" value={minEffectPct} onChange={(e) => setMinEffectPct(e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6, width: 110 }} />
        </div>
        <textarea placeholder="description" value={description} onChange={(e) => setDescription(e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6, width: "100%", minHeight: 50, marginBottom: 10 }} />
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={submit} style={{ padding: "8px 16px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontSize: 13 }}>
            {editingId ? "Save new version" : "Create rule"}
          </button>
          {editingId && (
            <button onClick={resetForm} style={{ padding: "8px 16px", background: "var(--surface-hover)", color: "var(--text-secondary)", border: "none", borderRadius: 6, fontSize: 13 }}>
              Cancel
            </button>
          )}
        </div>
      </Section>

      <Section title={`Rules (${rules.length})`}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "1px solid var(--border)", color: "var(--text-muted)" }}>
              <th style={{ padding: 8 }}>Code</th>
              <th style={{ padding: 8 }}>Name</th>
              <th style={{ padding: 8 }}>KPI</th>
              <th style={{ padding: 8 }}>Direction</th>
              <th style={{ padding: 8 }}>Threshold</th>
              <th style={{ padding: 8 }}>Min effect %</th>
              <th style={{ padding: 8 }}>Version</th>
              <th style={{ padding: 8 }}>Scope</th>
              <th style={{ padding: 8 }}>Status</th>
              <th style={{ padding: 8 }}></th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r) => (
              <tr key={r.id} style={{ borderBottom: "1px solid var(--border)" }}>
                <td style={{ padding: 8 }}>{r.rule_code}</td>
                <td style={{ padding: 8 }}>{r.rule_name}</td>
                <td style={{ padding: 8 }}>{r.kpi_code}</td>
                <td style={{ padding: 8 }}>{r.direction}</td>
                <td style={{ padding: 8 }}>{r.threshold_value}</td>
                <td style={{ padding: 8 }}>{r.min_effect_pct}</td>
                <td style={{ padding: 8 }}>v{r.version}</td>
                <td style={{ padding: 8 }}>
                  {r.organization_id ? (
                    <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Org</span>
                  ) : (
                    <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 999, background: "var(--info-bg)", color: "var(--info)" }}>Platform-wide</span>
                  )}
                </td>
                <td style={{ padding: 8 }}>
                  <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 999, background: r.status === "ACTIVE" ? "var(--success-bg)" : "var(--border)", color: r.status === "ACTIVE" ? "var(--success)" : "var(--text-muted)" }}>{r.status}</span>
                </td>
                <td style={{ padding: 8, display: "flex", gap: 6 }}>
                  <button onClick={() => startEdit(r)} style={{ padding: "4px 10px", background: "var(--surface-hover)", color: "var(--text-secondary)", border: "none", borderRadius: 6, fontSize: 12 }}>Edit</button>
                  <button onClick={() => toggle(r)} style={{ padding: "4px 10px", background: "var(--surface-hover)", color: "var(--text-secondary)", border: "none", borderRadius: 6, fontSize: 12 }}>
                    {r.status === "ACTIVE" ? "Disable" : "Enable"}
                  </button>
                </td>
              </tr>
            ))}
            {rules.length === 0 && (
              <tr><td colSpan={10} style={{ padding: 16, color: "var(--text-muted)", textAlign: "center" }}>No rules yet.</td></tr>
            )}
          </tbody>
        </table>
      </Section>
    </div>
  );
}
