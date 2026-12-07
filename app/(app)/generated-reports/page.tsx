"use client";
import { Fragment, useEffect, useState } from "react";
import { api } from "@/lib/api";

const REPORT_TYPES = ["PERFORMANCE", "ENERGY", "EMISSION", "ALERT", "DIAGNOSTIC", "MAINTENANCE"];
const SCOPE_TYPES = ["ORGANIZATION", "MACHINE"];
const PERIOD_PRESETS = ["LAST_7_DAYS", "LAST_30_DAYS", "LAST_90_DAYS", "MONTH_TO_DATE", "QUARTER_TO_DATE", "YEAR_TO_DATE"];

const STATUS_COLOR: Record<string, { bg: string; fg: string }> = {
  COMPLETED: { bg: "var(--success-bg)", fg: "var(--success)" },
  FAILED: { bg: "var(--error-bg)", fg: "var(--error)" },
};

export default function GeneratedReportsPage() {
  const [definitions, setDefinitions] = useState<any[]>([]);
  const [machines, setMachines] = useState<any[]>([]);
  const [archives, setArchives] = useState<any[]>([]);
  const [definitionId, setDefinitionId] = useState("");
  const [adHocReportType, setAdHocReportType] = useState(REPORT_TYPES[0]);
  const [adHocScopeType, setAdHocScopeType] = useState(SCOPE_TYPES[0]);
  const [machineId, setMachineId] = useState("");
  const [periodPreset, setPeriodPreset] = useState(PERIOD_PRESETS[1]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [detailById, setDetailById] = useState<Record<string, any>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function load() {
    api.listReportArchives().then(setArchives).catch((e) => setError(e.message));
  }

  useEffect(() => {
    api.listReportDefinitions().then(setDefinitions);
    api.listMachines().then((ms) => {
      setMachines(ms);
      if (ms.length) setMachineId(ms[0].id);
    });
    load();
  }, []);

  const selectedDefinition = definitions.find((d) => d.id === definitionId) ?? null;
  const effectiveScopeType = selectedDefinition ? selectedDefinition.scope_type : adHocScopeType;

  async function generate() {
    setError(null);
    setBusy(true);
    try {
      await api.generateReport({
        report_definition_id: definitionId || undefined,
        report_type: selectedDefinition ? undefined : adHocReportType,
        scope_type: selectedDefinition ? undefined : adHocScopeType,
        machine_id: effectiveScopeType === "MACHINE" ? machineId : undefined,
        period_preset: periodPreset,
      });
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleExpand(archive: any) {
    if (expanded === archive.id) {
      setExpanded(null);
      return;
    }
    setExpanded(archive.id);
    if (!detailById[archive.id]) {
      const full = await api.getReportArchive(archive.id);
      setDetailById((m) => ({ ...m, [archive.id]: full }));
    }
  }

  async function regenerate(id: string) {
    await api.regenerateReport(id);
    load();
  }

  function download(id: string, format: "XLSX" | "CSV", reportType: string) {
    fetch(api.downloadReportUrl(id, format), { headers: api.authHeaders() })
      .then((r) => r.blob())
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${reportType}_${id.slice(0, 8)}.${format.toLowerCase()}`;
        a.click();
        URL.revokeObjectURL(url);
      });
  }

  const machineLabel = (id: string | null) => {
    if (!id) return "-- organization --";
    const m = machines.find((m) => m.id === id);
    return m ? `${m.code} -- ${m.name}` : id.slice(0, 8);
  };

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Generated Reports</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        Each generation queries this platform&apos;s own live data (never a stub) and stores the resulting numbers as a
        snapshot. Download converts that stored snapshot into a real XLSX or CSV file on request -- PDF is not
        supported (no PDF-rendering library in this ported platform). Regenerating creates a new, higher-version row
        and marks the prior one superseded; a completed report is never edited in place.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr", gap: 24 }}>
        <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", height: "fit-content" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Generate a report</h2>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>From definition (optional)</label>
          <select value={definitionId} onChange={(e) => setDefinitionId(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            <option value="">-- ad hoc --</option>
            {definitions.filter((d) => d.is_enabled).map((d) => (<option key={d.id} value={d.id}>{d.report_name} ({d.report_type})</option>))}
          </select>
          {!selectedDefinition && (
            <>
              <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Report type</label>
              <select value={adHocReportType} onChange={(e) => setAdHocReportType(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
                {REPORT_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
              </select>
              <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Scope</label>
              <select value={adHocScopeType} onChange={(e) => setAdHocScopeType(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
                {SCOPE_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
              </select>
            </>
          )}
          {effectiveScopeType === "MACHINE" && (
            <>
              <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Machine</label>
              <select value={machineId} onChange={(e) => setMachineId(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
                {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
              </select>
            </>
          )}
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Period</label>
          <select value={periodPreset} onChange={(e) => setPeriodPreset(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {PERIOD_PRESETS.map((p) => (<option key={p} value={p}>{p}</option>))}
          </select>
          <button onClick={generate} disabled={busy} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
            {busy ? "Generating..." : "Generate now"}
          </button>
          {error && <div style={{ color: "var(--error)", marginTop: 8, fontSize: 13 }}>{error}</div>}
        </div>

        <div style={{ background: "var(--surface)", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px var(--shadow)", height: "fit-content" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
                <th style={{ padding: 12, fontSize: 13 }}>Type / Scope</th>
                <th style={{ padding: 12, fontSize: 13 }}>Period</th>
                <th style={{ padding: 12, fontSize: 13 }}>Status / Version</th>
                <th style={{ padding: 12, fontSize: 13 }}>Generated</th>
                <th style={{ padding: 12, fontSize: 13 }}></th>
              </tr>
            </thead>
            <tbody>
              {archives.map((a) => {
                const c = STATUS_COLOR[a.status] ?? { bg: "var(--surface-hover)", fg: "var(--text-muted)" };
                return (
                  <Fragment key={a.id}>
                    <tr style={{ borderTop: "1px solid var(--border)" }}>
                      <td style={{ padding: 12, fontSize: 13 }}>
                        {a.report_type}
                        <div style={{ color: "var(--text-muted)", fontSize: 11 }}>{machineLabel(a.machine_id)}</div>
                      </td>
                      <td style={{ padding: 12, fontSize: 12, color: "var(--text-muted)" }}>{a.period_start} &rarr; {a.period_end}</td>
                      <td style={{ padding: 12 }}>
                        <span style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, background: c.bg, color: c.fg }}>{a.status}</span>
                        <span style={{ color: "var(--text-muted)", fontSize: 11, marginLeft: 6 }}>
                          v{a.report_version}{a.superseded_by_id ? " (superseded)" : ""}
                        </span>
                      </td>
                      <td style={{ padding: 12, fontSize: 12, color: "var(--text-muted)" }}>{new Date(a.generated_at).toLocaleString()}</td>
                      <td style={{ padding: 12, whiteSpace: "nowrap" }}>
                        <button onClick={() => toggleExpand(a)} style={{ background: "none", border: "1px solid var(--border)", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12, marginRight: 6 }}>
                          {expanded === a.id ? "Hide" : "View"}
                        </button>
                        {a.status === "COMPLETED" && !a.superseded_by_id && (
                          <button onClick={() => regenerate(a.id)} style={{ background: "none", border: "1px solid var(--border)", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}>
                            Regenerate
                          </button>
                        )}
                      </td>
                    </tr>
                    {expanded === a.id && (
                      <tr>
                        <td colSpan={5} style={{ padding: 16, background: "var(--bg-elevated)" }}>
                          {a.status === "FAILED" && <div style={{ color: "var(--error)", fontSize: 13, marginBottom: 8 }}>{a.error_message}</div>}
                          {a.status === "COMPLETED" && (
                            <>
                              <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 12 }}>
                                {Object.entries(detailById[a.id]?.content?.summary ?? {}).map(([k, v]) => (
                                  <div key={k} style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 6, padding: "8px 12px" }}>
                                    <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{k}</div>
                                    <div style={{ fontSize: 15, fontWeight: 600 }}>{String(v)}</div>
                                  </div>
                                ))}
                              </div>
                              <button onClick={() => download(a.id, "XLSX", a.report_type)} style={{ background: "none", border: "none", padding: 0, fontSize: 12, color: "var(--gold-bright)", marginRight: 16, cursor: "pointer", textDecoration: "underline" }}>Download .xlsx</button>
                              <button onClick={() => download(a.id, "CSV", a.report_type)} style={{ background: "none", border: "none", padding: 0, fontSize: 12, color: "var(--gold-bright)", cursor: "pointer", textDecoration: "underline" }}>Download .csv</button>
                            </>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {archives.length === 0 && (
                <tr><td colSpan={5} style={{ padding: 12, color: "var(--text-muted)", fontSize: 13 }}>No reports generated yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
