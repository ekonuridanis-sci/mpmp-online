"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const KPI_CODES = ["BOILER_DIRECT_EFFICIENCY", "BOILER_SPECIFIC_FUEL_CONSUMPTION", "BOILER_FUEL_ENERGY_INPUT", "BOILER_FUEL_RATE", "BOILER_STEAM_LOAD"];
const SCOPE_TYPES = ["MACHINE", "SITE", "MACHINE_TYPE", "ORGANIZATION"];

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

export default function TargetsPage() {
  const [targets, setTargets] = useState<any[]>([]);
  const [machines, setMachines] = useState<any[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [machineTypes, setMachineTypes] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [scopeType, setScopeType] = useState("MACHINE");
  const [scopeId, setScopeId] = useState("");
  const [definitionCode, setDefinitionCode] = useState(KPI_CODES[0]);
  const [targetValue, setTargetValue] = useState("");
  const [unitLabel, setUnitLabel] = useState("%");
  const [direction, setDirection] = useState("HIGHER_IS_BETTER");
  const [excellentPct, setExcellentPct] = useState("2");
  const [warningPct, setWarningPct] = useState("3");
  const [criticalPct, setCriticalPct] = useState("6");
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10));
  const [source, setSource] = useState("");

  function load() {
    api.listTargets().then(setTargets).catch((e) => setError(e.message));
  }
  useEffect(() => {
    load();
    api.listMachines().then(setMachines);
    api.listSites().then(setSites);
    api.listMachineTypes().then(setMachineTypes);
  }, []);

  const scopeOptions = scopeType === "MACHINE" ? machines : scopeType === "SITE" ? sites : scopeType === "MACHINE_TYPE" ? machineTypes : [];

  function resetForm() {
    setEditingId(null);
    setScopeType("MACHINE");
    setScopeId("");
    setDefinitionCode(KPI_CODES[0]);
    setTargetValue("");
    setUnitLabel("%");
    setDirection("HIGHER_IS_BETTER");
    setExcellentPct("2");
    setWarningPct("3");
    setCriticalPct("6");
    setEffectiveFrom(new Date().toISOString().slice(0, 10));
    setSource("");
  }

  function startEdit(t: any) {
    setEditingId(t.id);
    setScopeType(t.scope_type);
    setScopeId(t.machine_id ?? t.site_id ?? t.machine_type_id ?? "");
    setDefinitionCode(t.definition_code);
    setTargetValue(String(t.target_value));
    setUnitLabel(t.unit_label ?? "");
    setDirection(t.direction);
    setExcellentPct(String(t.excellent_deviation_pct));
    setWarningPct(String(t.warning_deviation_pct));
    setCriticalPct(String(t.critical_deviation_pct));
    setEffectiveFrom(t.effective_from);
    setSource(t.source ?? "");
  }

  async function submit() {
    setError(null);
    try {
      if (editingId) {
        await api.updateTarget(editingId, {
          target_value: Number(targetValue),
          unit_label: unitLabel || undefined,
          direction,
          excellent_deviation_pct: Number(excellentPct),
          warning_deviation_pct: Number(warningPct),
          critical_deviation_pct: Number(criticalPct),
          effective_from: effectiveFrom,
          source: source || undefined,
        });
      } else {
        const body: any = {
          scope_type: scopeType,
          definition_code: definitionCode,
          target_value: Number(targetValue),
          unit_label: unitLabel || undefined,
          direction,
          excellent_deviation_pct: Number(excellentPct),
          warning_deviation_pct: Number(warningPct),
          critical_deviation_pct: Number(criticalPct),
          effective_from: effectiveFrom,
          source: source || undefined,
        };
        if (scopeType === "MACHINE") body.machine_id = scopeId;
        if (scopeType === "SITE") body.site_id = scopeId;
        if (scopeType === "MACHINE_TYPE") body.machine_type_id = scopeId;
        await api.createTarget(body);
      }
      resetForm();
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function remove(id: string) {
    setError(null);
    try {
      await api.deleteTarget(id);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  function scopeLabel(t: any) {
    if (t.scope_type === "MACHINE") return machines.find((m) => m.id === t.machine_id)?.code ?? t.machine_id;
    if (t.scope_type === "SITE") return sites.find((s) => s.id === t.site_id)?.name ?? t.site_id;
    if (t.scope_type === "MACHINE_TYPE") return machineTypes.find((mt) => mt.id === t.machine_type_id)?.name ?? t.machine_type_id;
    return "Organization";
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Targets</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        A target can be set at machine, site, machine-type, or organization scope. When a KPI is evaluated, the
        most specific target that applies wins -- machine beats site beats machine type beats organization. The three
        deviation fields define the EXCELLENT / WARNING / CRITICAL bands directly in the KPI&apos;s own units, not as
        hardcoded thresholds in code.
      </p>
      {error && <div style={{ color: "var(--error)", marginBottom: 12, fontSize: 13 }}>{error}</div>}

      <Section title={editingId ? "Edit target" : "New target"}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
          <select value={scopeType} onChange={(e) => { setScopeType(e.target.value); setScopeId(""); }} disabled={!!editingId} style={inputStyle}>
            {SCOPE_TYPES.map((s) => (<option key={s} value={s}>{s}</option>))}
          </select>
          {scopeType !== "ORGANIZATION" && (
            <select value={scopeId} onChange={(e) => setScopeId(e.target.value)} disabled={!!editingId} style={inputStyle}>
              <option value="">-- select --</option>
              {scopeOptions.map((o: any) => (<option key={o.id} value={o.id}>{o.code ? `${o.code} -- ${o.name}` : o.name}</option>))}
            </select>
          )}
          <select value={definitionCode} onChange={(e) => setDefinitionCode(e.target.value)} disabled={!!editingId} style={inputStyle}>
            {KPI_CODES.map((k) => (<option key={k} value={k}>{k}</option>))}
          </select>
          <select value={direction} onChange={(e) => setDirection(e.target.value)} style={inputStyle}>
            <option value="HIGHER_IS_BETTER">Higher is better</option>
            <option value="LOWER_IS_BETTER">Lower is better</option>
          </select>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
          <input placeholder="target value" value={targetValue} onChange={(e) => setTargetValue(e.target.value)} style={{ ...inputStyle, width: 120 }} />
          <input placeholder="unit label (e.g. %)" value={unitLabel} onChange={(e) => setUnitLabel(e.target.value)} style={{ ...inputStyle, width: 130 }} />
          <input placeholder="excellent deviation" value={excellentPct} onChange={(e) => setExcellentPct(e.target.value)} style={{ ...inputStyle, width: 150 }} />
          <input placeholder="warning deviation" value={warningPct} onChange={(e) => setWarningPct(e.target.value)} style={{ ...inputStyle, width: 150 }} />
          <input placeholder="critical deviation" value={criticalPct} onChange={(e) => setCriticalPct(e.target.value)} style={{ ...inputStyle, width: 150 }} />
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
          <div>
            <label style={{ display: "block", fontSize: 12, marginBottom: 4 }}>Effective from</label>
            <input type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} style={inputStyle} />
          </div>
          <input placeholder="source (optional)" value={source} onChange={(e) => setSource(e.target.value)} style={{ ...inputStyle, width: 220, alignSelf: "flex-end" }} />
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            onClick={submit}
            disabled={targetValue === "" || (!editingId && scopeType !== "ORGANIZATION" && !scopeId)}
            style={{ padding: "8px 16px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontSize: 13 }}
          >
            {editingId ? "Save changes" : "Create target"}
          </button>
          {editingId && (
            <button onClick={resetForm} style={{ padding: "8px 16px", background: "var(--surface-hover)", color: "var(--text-secondary)", border: "none", borderRadius: 6, fontSize: 13 }}>
              Cancel
            </button>
          )}
        </div>
      </Section>

      <Section title={`Targets (${targets.length})`}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "1px solid var(--border)", color: "var(--text-muted)" }}>
              <th style={{ padding: 8 }}>Scope</th>
              <th style={{ padding: 8 }}>KPI</th>
              <th style={{ padding: 8 }}>Target</th>
              <th style={{ padding: 8 }}>Direction</th>
              <th style={{ padding: 8 }}>Bands (E/W/C)</th>
              <th style={{ padding: 8 }}>Effective from</th>
              <th style={{ padding: 8 }}></th>
            </tr>
          </thead>
          <tbody>
            {targets.map((t) => (
              <tr key={t.id} style={{ borderBottom: "1px solid var(--border)" }}>
                <td style={{ padding: 8 }}>
                  <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 999, background: "var(--info-bg)", color: "var(--info)", marginRight: 6 }}>{t.scope_type}</span>
                  {scopeLabel(t)}
                </td>
                <td style={{ padding: 8 }}>{t.definition_code}</td>
                <td style={{ padding: 8 }}>{t.target_value} {t.unit_label}</td>
                <td style={{ padding: 8 }}>{t.direction}</td>
                <td style={{ padding: 8 }}>{t.excellent_deviation_pct} / {t.warning_deviation_pct} / {t.critical_deviation_pct}</td>
                <td style={{ padding: 8 }}>{t.effective_from}{new Date(t.effective_from) > new Date() && <span style={{ fontSize: 11, color: "var(--warning)", marginLeft: 6 }}>future</span>}</td>
                <td style={{ padding: 8, display: "flex", gap: 6 }}>
                  <button onClick={() => startEdit(t)} style={{ padding: "4px 10px", background: "var(--surface-hover)", color: "var(--text-secondary)", border: "none", borderRadius: 6, fontSize: 12 }}>Edit</button>
                  <button onClick={() => remove(t.id)} style={{ padding: "4px 10px", background: "var(--error-bg)", color: "var(--error)", border: "none", borderRadius: 6, fontSize: 12 }}>Delete</button>
                </td>
              </tr>
            ))}
            {targets.length === 0 && (
              <tr><td colSpan={7} style={{ padding: 16, color: "var(--text-muted)", textAlign: "center" }}>No targets yet.</td></tr>
            )}
          </tbody>
        </table>
      </Section>
    </div>
  );
}
