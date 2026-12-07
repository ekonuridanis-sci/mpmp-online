"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const REPORT_TYPES = ["PERFORMANCE", "ENERGY", "EMISSION", "ALERT", "DIAGNOSTIC", "MAINTENANCE"];
const SCOPE_TYPES = ["ORGANIZATION", "MACHINE"];
const PERIOD_PRESETS = ["LAST_7_DAYS", "LAST_30_DAYS", "LAST_90_DAYS", "MONTH_TO_DATE", "QUARTER_TO_DATE", "YEAR_TO_DATE"];
const FORMATS = ["XLSX", "CSV", "JSON"];

export default function ReportDefinitionsPage() {
  const [definitions, setDefinitions] = useState<any[]>([]);
  const [reportCode, setReportCode] = useState("");
  const [reportName, setReportName] = useState("");
  const [description, setDescription] = useState("");
  const [reportType, setReportType] = useState(REPORT_TYPES[0]);
  const [scopeType, setScopeType] = useState(SCOPE_TYPES[0]);
  const [defaultPeriod, setDefaultPeriod] = useState(PERIOD_PRESETS[1]);
  const [defaultFormat, setDefaultFormat] = useState(FORMATS[0]);
  const [error, setError] = useState<string | null>(null);

  function load() {
    api.listReportDefinitions().then(setDefinitions).catch((e) => setError(e.message));
  }

  useEffect(() => {
    load();
  }, []);

  async function create() {
    setError(null);
    try {
      await api.createReportDefinition({
        report_code: reportCode, report_name: reportName, description: description || undefined,
        report_type: reportType, scope_type: scopeType, default_period: defaultPeriod, default_format: defaultFormat,
      });
      setReportCode(""); setReportName(""); setDescription("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function toggleEnabled(id: string, enabled: boolean) {
    await api.updateReportDefinition(id, { is_enabled: !enabled });
    load();
  }

  async function remove(id: string) {
    await api.deleteReportDefinition(id);
    load();
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Report Definitions</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        Reusable templates for Generated Reports -- what kind of numbers (report type), from where (scope), over what
        default window, and in what default file format. A definition with no organization is a platform-wide
        template any organization can generate from.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 24 }}>
        <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New definition</h2>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Code</label>
          <input value={reportCode} onChange={(e) => setReportCode(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Name</label>
          <input value={reportName} onChange={(e) => setReportName(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Description</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Report type</label>
          <select value={reportType} onChange={(e) => setReportType(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {REPORT_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Scope</label>
          <select value={scopeType} onChange={(e) => setScopeType(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {SCOPE_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Default period</label>
          <select value={defaultPeriod} onChange={(e) => setDefaultPeriod(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {PERIOD_PRESETS.map((p) => (<option key={p} value={p}>{p}</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Default format</label>
          <select value={defaultFormat} onChange={(e) => setDefaultFormat(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {FORMATS.map((f) => (<option key={f} value={f}>{f}</option>))}
          </select>
          <button onClick={create} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Create definition
          </button>
          {error && <div style={{ color: "var(--error)", marginTop: 8, fontSize: 13 }}>{error}</div>}
        </div>

        <div style={{ background: "var(--surface)", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px var(--shadow)", height: "fit-content" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
                <th style={{ padding: 12, fontSize: 13 }}>Name / Code</th>
                <th style={{ padding: 12, fontSize: 13 }}>Type / Scope</th>
                <th style={{ padding: 12, fontSize: 13 }}>Default period / format</th>
                <th style={{ padding: 12, fontSize: 13 }}>Enabled</th>
                <th style={{ padding: 12, fontSize: 13 }}></th>
              </tr>
            </thead>
            <tbody>
              {definitions.map((d) => (
                <tr key={d.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: 12, fontSize: 13 }}>
                    {d.report_name}
                    <div style={{ color: "var(--text-muted)", fontSize: 11 }}>{d.report_code}{d.organization_id ? "" : " -- platform-wide"}</div>
                  </td>
                  <td style={{ padding: 12, fontSize: 13 }}>{d.report_type} / {d.scope_type}</td>
                  <td style={{ padding: 12, fontSize: 12, color: "var(--text-muted)" }}>{d.default_period} / {d.default_format}</td>
                  <td style={{ padding: 12, fontSize: 13 }}>{d.is_enabled ? "Yes" : "No"}</td>
                  <td style={{ padding: 12, whiteSpace: "nowrap" }}>
                    <button onClick={() => toggleEnabled(d.id, d.is_enabled)} style={{ background: "none", border: "1px solid var(--border)", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12, marginRight: 6 }}>
                      {d.is_enabled ? "Disable" : "Enable"}
                    </button>
                    <button onClick={() => remove(d.id)} style={{ background: "none", border: "1px solid var(--error)", color: "var(--error)", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {definitions.length === 0 && (
                <tr><td colSpan={5} style={{ padding: 12, color: "var(--text-muted)", fontSize: 13 }}>No report definitions yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
