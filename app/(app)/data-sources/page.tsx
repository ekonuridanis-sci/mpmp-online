"use client";
import { Fragment, useEffect, useState } from "react";
import { api } from "@/lib/api";

const SOURCE_TYPES = ["SCADA", "PLC", "HISTORIAN", "IOT_GATEWAY", "MANUAL", "OTHER"];
const DATA_TYPES = ["FLOAT", "INT", "BOOL", "STRING"];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "#fff", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px rgba(0,0,0,0.1)", marginBottom: 20 }}>
      <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>{title}</h2>
      {children}
    </div>
  );
}

export default function DataSourcesPage() {
  const [sources, setSources] = useState<any[]>([]);
  const [machines, setMachines] = useState<any[]>([]);
  const [tagsBySource, setTagsBySource] = useState<Record<string, any[]>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [sourceCode, setSourceCode] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [sourceType, setSourceType] = useState("SCADA");
  const [sourceMachineId, setSourceMachineId] = useState("");
  const [sourceDescription, setSourceDescription] = useState("");

  const [tagCode, setTagCode] = useState("");
  const [tagName, setTagName] = useState("");
  const [tagMachineId, setTagMachineId] = useState("");
  const [tagDataType, setTagDataType] = useState("FLOAT");
  const [tagUnit, setTagUnit] = useState("");

  function load() {
    api.listDataSources().then(setSources).catch((e) => setError(e.message));
  }

  useEffect(() => {
    api.listMachines().then(setMachines);
    load();
  }, []);

  function loadTags(sourceId: string) {
    api.listDataTags(sourceId).then((rows) => setTagsBySource((prev) => ({ ...prev, [sourceId]: rows })));
  }

  function toggleExpand(sourceId: string) {
    if (expanded === sourceId) {
      setExpanded(null);
      return;
    }
    setExpanded(sourceId);
    if (!tagsBySource[sourceId]) loadTags(sourceId);
  }

  async function createSource() {
    setError(null);
    try {
      await api.createDataSource({
        source_code: sourceCode, source_name: sourceName, source_type: sourceType,
        machine_id: sourceMachineId || undefined, description: sourceDescription || undefined,
      });
      setSourceCode(""); setSourceName(""); setSourceDescription("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function createTag(sourceId: string) {
    setError(null);
    try {
      await api.createDataTag({
        data_source_id: sourceId, tag_code: tagCode, tag_name: tagName,
        machine_id: tagMachineId || undefined, data_type: tagDataType, unit: tagUnit || undefined,
      });
      setTagCode(""); setTagName(""); setTagUnit("");
      loadTags(sourceId);
    } catch (e: any) {
      setError(e.message);
    }
  }

  const machineLabel = (id: string | null) => {
    if (!id) return "--";
    const m = machines.find((m) => m.id === id);
    return m ? `${m.code} -- ${m.name}` : id.slice(0, 8);
  };

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Data Sources &amp; Tags</h1>
      <p style={{ color: "#64748b", fontSize: 13, marginBottom: 16 }}>
        Registry/catalogue of external data sources (SCADA, PLC, historian, IoT gateways) and the tags they expose,
        for reference and mapping purposes. This is a trimmed-down port of the original&apos;s much larger live
        ingestion engine -- encrypted connection credentials, protocol connectors, connection testing, live
        measurement streaming, and sensor-freshness/data-quality monitoring are not included here. Tags carry a
        direct machine/parameter link instead of the original&apos;s separate versioned tag-mapping table.
      </p>

      <Section title="New data source">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Code</label>
            <input value={sourceCode} onChange={(e) => setSourceCode(e.target.value)} style={{ padding: 8, border: "1px solid #cbd5e1", borderRadius: 6, width: 120 }} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Name</label>
            <input value={sourceName} onChange={(e) => setSourceName(e.target.value)} style={{ padding: 8, border: "1px solid #cbd5e1", borderRadius: 6, width: 160 }} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Type</label>
            <select value={sourceType} onChange={(e) => setSourceType(e.target.value)} style={{ padding: 8, border: "1px solid #cbd5e1", borderRadius: 6 }}>
              {SOURCE_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
            </select>
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Linked machine (optional)</label>
            <select value={sourceMachineId} onChange={(e) => setSourceMachineId(e.target.value)} style={{ padding: 8, border: "1px solid #cbd5e1", borderRadius: 6 }}>
              <option value="">-- none --</option>
              {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
            </select>
          </div>
          <div style={{ flex: 1, minWidth: 160 }}>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Description</label>
            <input value={sourceDescription} onChange={(e) => setSourceDescription(e.target.value)} style={{ padding: 8, border: "1px solid #cbd5e1", borderRadius: 6, width: "100%" }} />
          </div>
          <button onClick={createSource} style={{ padding: "8px 14px", background: "#2563eb", color: "#fff", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Create
          </button>
        </div>
        {error && <div style={{ color: "#dc2626", marginTop: 8, fontSize: 13 }}>{error}</div>}
      </Section>

      <div style={{ background: "#fff", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,0.1)" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "#f1f5f9", textAlign: "left" }}>
              <th style={{ padding: 12, fontSize: 13 }}>Code / Name</th>
              <th style={{ padding: 12, fontSize: 13 }}>Type</th>
              <th style={{ padding: 12, fontSize: 13 }}>Linked machine</th>
              <th style={{ padding: 12, fontSize: 13 }}>Status</th>
              <th style={{ padding: 12, fontSize: 13 }}></th>
            </tr>
          </thead>
          <tbody>
            {sources.map((s) => (
              <Fragment key={s.id}>
                <tr style={{ borderTop: "1px solid #e2e8f0" }}>
                  <td style={{ padding: 12 }}>
                    <strong>{s.source_name}</strong>
                    <div style={{ fontFamily: "monospace", fontSize: 12, color: "#94a3b8" }}>{s.source_code}</div>
                  </td>
                  <td style={{ padding: 12, fontSize: 13, color: "#64748b" }}>{s.source_type}</td>
                  <td style={{ padding: 12, fontSize: 13, color: "#64748b" }}>{machineLabel(s.machine_id)}</td>
                  <td style={{ padding: 12, fontSize: 13 }}>{s.status}</td>
                  <td style={{ padding: 12 }}>
                    <button onClick={() => toggleExpand(s.id)} style={{ padding: "4px 10px", background: "#1e293b", color: "#fff", border: "none", borderRadius: 6, fontSize: 12 }}>
                      {expanded === s.id ? "Hide tags" : "Manage tags"}
                    </button>
                  </td>
                </tr>
                {expanded === s.id && (
                  <tr>
                    <td colSpan={5} style={{ padding: "0 12px 16px", background: "#f8fafc" }}>
                      <div style={{ display: "flex", gap: 6, marginBottom: 10, flexWrap: "wrap", paddingTop: 10 }}>
                        <input value={tagCode} onChange={(e) => setTagCode(e.target.value)} placeholder="Tag code" style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6, width: 110 }} />
                        <input value={tagName} onChange={(e) => setTagName(e.target.value)} placeholder="Tag name" style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6, width: 130 }} />
                        <select value={tagMachineId} onChange={(e) => setTagMachineId(e.target.value)} style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6 }}>
                          <option value="">-- no machine --</option>
                          {machines.map((m) => (<option key={m.id} value={m.id}>{m.code}</option>))}
                        </select>
                        <select value={tagDataType} onChange={(e) => setTagDataType(e.target.value)} style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6 }}>
                          {DATA_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
                        </select>
                        <input value={tagUnit} onChange={(e) => setTagUnit(e.target.value)} placeholder="Unit" style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6, width: 70 }} />
                        <button onClick={() => createTag(s.id)} style={{ padding: "6px 10px", background: "#2563eb", color: "#fff", border: "none", borderRadius: 6, fontSize: 12 }}>
                          Add tag
                        </button>
                      </div>
                      {(tagsBySource[s.id] ?? []).map((t) => (
                        <div key={t.id} style={{ borderBottom: "1px solid #e2e8f0", padding: "6px 0", fontSize: 13 }}>
                          <strong>{t.tag_name}</strong> <span style={{ fontFamily: "monospace", color: "#94a3b8" }}>({t.tag_code})</span>
                          {" "}&middot; {t.data_type}{t.unit ? ` (${t.unit})` : ""}
                          {t.machine_id && <> &middot; {machineLabel(t.machine_id)}</>}
                        </div>
                      ))}
                      {(tagsBySource[s.id] ?? []).length === 0 && <p style={{ color: "#94a3b8", fontSize: 13 }}>No tags yet.</p>}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
        {sources.length === 0 && <p style={{ color: "#94a3b8", fontSize: 13, padding: 12 }}>No data sources yet.</p>}
      </div>
    </div>
  );
}
