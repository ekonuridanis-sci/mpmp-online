"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const BUCKET_SIZES = ["HOUR", "DAY"];
const METHODS = ["AVG", "MIN", "MAX", "SUM", "LAST"];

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

function QualityBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; color: string }> = {
    VALID: { bg: "var(--success-bg)", color: "var(--success)" },
    VALID_WITH_WARNING: { bg: "var(--warning-bg)", color: "var(--warning)" },
    INVALID: { bg: "var(--error-bg)", color: "var(--error)" },
    UNDER_REVIEW: { bg: "var(--surface-hover)", color: "var(--text-secondary)" },
    ESTIMATED: { bg: "var(--info-bg)", color: "var(--info)" },
  };
  const c = map[status] ?? map.UNDER_REVIEW;
  return <span style={{ fontSize: 11, padding: "2px 6px", borderRadius: 999, background: c.bg, color: c.color }}>{status}</span>;
}

export default function HistorianPage() {
  const [machines, setMachines] = useState<any[]>([]);
  const [machineId, setMachineId] = useState("");
  const [parameters, setParameters] = useState<any[]>([]);
  const [parameterId, setParameterId] = useState("");
  const [measurements, setMeasurements] = useState<any[]>([]);
  const [aggregates, setAggregates] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [syncResult, setSyncResult] = useState<string | null>(null);

  const [manualRecordedAt, setManualRecordedAt] = useState("");
  const [manualValue, setManualValue] = useState("");

  const [bucketSize, setBucketSize] = useState("DAY");
  const [method, setMethod] = useState("AVG");
  const [aggFrom, setAggFrom] = useState("");
  const [aggTo, setAggTo] = useState("");

  useEffect(() => {
    api.listMachines().then(setMachines);
  }, []);

  useEffect(() => {
    if (!machineId) { setParameters([]); setParameterId(""); return; }
    api.listMachineParameters(machineId).then((ps) => setParameters(ps.filter((p: any) => p.enabled)));
  }, [machineId]);

  function loadMeasurements() {
    if (!machineId) return;
    api.listHistorianMeasurements({ machine_id: machineId, parameter_definition_id: parameterId || undefined, limit: 100 }).then(setMeasurements).catch((e) => setError(e.message));
  }

  function loadAggregates() {
    if (!machineId || !parameterId) { setAggregates([]); return; }
    api.listHistorianAggregates({ machine_id: machineId, parameter_definition_id: parameterId, bucket_size: bucketSize }).then(setAggregates).catch(() => setAggregates([]));
  }

  useEffect(() => { loadMeasurements(); loadAggregates(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [machineId, parameterId]);

  async function doSync() {
    setError(null); setSyncResult(null);
    try {
      const res = await api.syncHistorianMeasurements(machineId || undefined);
      setSyncResult(`Synced ${res.synced} new reading(s) from measurements.`);
      loadMeasurements();
    } catch (e: any) { setError(e.message); }
  }

  async function addManual() {
    setError(null);
    try {
      await api.createHistorianMeasurement({ machine_id: machineId, parameter_definition_id: parameterId, recorded_at: manualRecordedAt, raw_value: manualValue ? Number(manualValue) : undefined });
      setManualRecordedAt(""); setManualValue("");
      loadMeasurements();
    } catch (e: any) { setError(e.message); }
  }

  async function computeAgg() {
    setError(null);
    try {
      const res = await api.computeHistorianAggregates({ machine_id: machineId, parameter_definition_id: parameterId, bucket_size: bucketSize, method, from: aggFrom, to: aggTo });
      setSyncResult(`Computed ${res.buckets_computed} bucket(s).`);
      loadAggregates();
    } catch (e: any) { setError(e.message); }
  }

  const parameterLabel = (id: string) => parameters.find((p) => p.id === id)?.name ?? id.slice(0, 8);

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Industrial Historian</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        A source-agnostic view of readings, consolidated from the existing measurements/import data (the
        &ldquo;Sync&rdquo; button) plus direct manual entries. This is a trimmed foundation port of the original&apos;s
        much larger Historian + Data Warehouse subsystem -- no reconciliation engine, dimensional warehouse, lineage
        or retention in this batch. &ldquo;Raw&rdquo; and &ldquo;validated&rdquo; are the same row, two different
        moments: a quality check only ever updates the status, never the value.
      </p>
      {error && <div style={{ color: "var(--error)", marginBottom: 12, fontSize: 13 }}>{error}</div>}
      {syncResult && <div style={{ color: "var(--success)", marginBottom: 12, fontSize: 13 }}>{syncResult}</div>}

      <Section title="Filters">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <select value={machineId} onChange={(e) => setMachineId(e.target.value)} style={{ ...inputStyle, width: 220 }}>
            <option value="">-- select machine --</option>
            {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
          </select>
          <select value={parameterId} onChange={(e) => setParameterId(e.target.value)} style={{ ...inputStyle, width: 200 }} disabled={!machineId}>
            <option value="">-- all parameters --</option>
            {parameters.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
          </select>
          <button onClick={doSync} style={btnStyle} disabled={!machineId && machines.length === 0}>Sync from measurements</button>
        </div>
      </Section>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        <Section title="Manual entry">
          <p style={{ color: "var(--text-muted)", fontSize: 12, marginBottom: 10 }}>
            Requires a machine and parameter selected above. This is this ported platform&apos;s stand-in for the
            original&apos;s IoT adapter, since no live ingestion pipeline exists here.
          </p>
          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            <input type="datetime-local" value={manualRecordedAt} onChange={(e) => setManualRecordedAt(e.target.value)} style={inputStyle} />
            <input type="number" value={manualValue} onChange={(e) => setManualValue(e.target.value)} placeholder="Value" style={{ ...inputStyle, width: 100 }} />
            <button onClick={addManual} style={btnStyle} disabled={!machineId || !parameterId || !manualRecordedAt}>Add reading</button>
          </div>
        </Section>

        <Section title="Compute aggregates">
          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            <select value={bucketSize} onChange={(e) => setBucketSize(e.target.value)} style={inputStyle}>
              {BUCKET_SIZES.map((b) => (<option key={b} value={b}>{b}</option>))}
            </select>
            <select value={method} onChange={(e) => setMethod(e.target.value)} style={inputStyle}>
              {METHODS.map((m) => (<option key={m} value={m}>{m}</option>))}
            </select>
            <input type="datetime-local" value={aggFrom} onChange={(e) => setAggFrom(e.target.value)} style={inputStyle} />
            <input type="datetime-local" value={aggTo} onChange={(e) => setAggTo(e.target.value)} style={inputStyle} />
            <button onClick={computeAgg} style={btnStyle} disabled={!machineId || !parameterId || !aggFrom || !aggTo}>Compute</button>
          </div>
          <p style={{ color: "var(--text-muted)", fontSize: 12 }}>
            SUM is only allowed for parameters flagged cumulative (e.g. fuel consumption, steam production) -- a
            temperature or pressure parameter will cleanly reject SUM rather than produce a meaningless total.
          </p>
        </Section>
      </div>

      <Section title="Readings">
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: "left", color: "var(--text-muted)" }}>
              <th style={{ padding: "4px 0" }}>Recorded at</th>
              <th>Source</th>
              <th>Value</th>
              <th>Quality</th>
            </tr>
          </thead>
          <tbody>
            {measurements.map((m) => (
              <tr key={m.id} style={{ borderTop: "1px solid var(--border)" }}>
                <td style={{ padding: "4px 0" }}>{new Date(m.recorded_at).toLocaleString()}</td>
                <td style={{ color: "var(--text-muted)" }}>{m.source_type}</td>
                <td>{m.raw_value ?? "--"}</td>
                <td><QualityBadge status={m.quality_status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {measurements.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13, marginTop: 8 }}>No readings yet -- select a machine, then Sync or add a manual entry.</p>}
      </Section>

      {parameterId && (
        <Section title={`Aggregates -- ${parameterLabel(parameterId)}`}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: "left", color: "var(--text-muted)" }}>
                <th style={{ padding: "4px 0" }}>Bucket</th>
                <th>Method</th>
                <th>Value</th>
                <th>Samples</th>
              </tr>
            </thead>
            <tbody>
              {aggregates.map((a) => (
                <tr key={a.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: "4px 0" }}>{new Date(a.bucket_start).toLocaleString()}</td>
                  <td>{a.method}</td>
                  <td>{a.value}</td>
                  <td style={{ color: "var(--text-muted)" }}>{a.sample_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {aggregates.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13, marginTop: 8 }}>No aggregates computed yet.</p>}
        </Section>
      )}
    </div>
  );
}
