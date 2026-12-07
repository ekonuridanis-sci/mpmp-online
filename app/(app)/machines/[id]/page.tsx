"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";

export default function MachineDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const [machine, setMachine] = useState<any>(null);
  const [parameters, setParameters] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [activeBatch, setActiveBatch] = useState<any>(null);
  const [results, setResults] = useState<any[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<any[]>([]);
  const [resetArmed, setResetArmed] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  function load() {
    api.getMachine(id).then(setMachine);
    api.listMachineParameters(id).then(setParameters);
    api.listBatches(id).then(setBatches);
    api.getMachineEvents(id, 50).then(setTimeline).catch(() => {});
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function createAndEnter() {
    setError(null);
    setMessage(null);
    try {
      const code = `TRIAL-${new Date().toISOString().slice(0, 10)}-${Math.floor(Math.random() * 1000)}`;
      const batch = await api.createBatch(id, code, new Date().toISOString().slice(0, 10));
      const numericValues: Record<string, number> = {};
      for (const [k, v] of Object.entries(values)) {
        if (v !== "" && v !== undefined) numericValues[k] = Number(v);
      }
      await api.setMeasurements(batch.id, numericValues);
      const validated = await api.validateBatch(batch.id);
      if (validated.missing_required?.length) {
        setError(`Missing required parameters: ${validated.missing_required.join(", ")}`);
        setActiveBatch(validated);
        load();
        return;
      }
      const calc = await api.calculateBatch(batch.id);
      setResults(calc.results);
      setActiveBatch(calc.batch);
      setMessage(`Batch ${code} calculated successfully.`);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function resetDemoData() {
    if (!resetArmed) {
      setResetArmed(true);
      return;
    }
    setResetBusy(true);
    setResetMessage(null);
    setError(null);
    try {
      const result = await api.resetDemoData(id);
      setResetMessage(`Dihapus: ${result.deleted_batches} batch, ${result.deleted_alerts} alert. Mesin ini sekarang kosong, siap diisi ulang.`);
      setResults([]);
      setActiveBatch(null);
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setResetBusy(false);
      setResetArmed(false);
    }
  }

  async function viewBatchResults(batchId: string) {
    setError(null);
    try {
      const res = await api.listResults({ batchId });
      setResults(res);
      setActiveBatch(batches.find((b) => b.id === batchId));
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>{machine?.name}</h1>
      <p style={{ color: "var(--text-muted)", marginBottom: 8 }}>
        {machine?.code} · Rated capacity {machine?.rated_capacity} {machine?.rated_capacity_unit}
        {machine?.is_demo && (
          <span style={{ marginLeft: 8, fontSize: 11, background: "var(--warning-bg)", color: "var(--warning)", padding: "2px 6px", borderRadius: 4 }}>
            DEMO -- trial data, not real operational data
          </span>
        )}
      </p>

      {machine?.is_demo && (
        <div style={{ marginBottom: 20 }}>
          <button
            onClick={resetDemoData}
            disabled={resetBusy}
            style={{
              padding: "6px 12px",
              background: resetArmed ? "var(--error)" : "var(--surface)",
              color: resetArmed ? "var(--on-gold)" : "var(--error)",
              border: "1px solid var(--error)",
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            {resetBusy ? "Menghapus..." : resetArmed ? "Klik sekali lagi untuk konfirmasi hapus semua data" : "Reset data demo mesin ini"}
          </button>
          {resetArmed && !resetBusy && (
            <button
              onClick={() => setResetArmed(false)}
              style={{ marginLeft: 8, padding: "6px 12px", background: "none", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12, color: "var(--text-muted)" }}
            >
              Batal
            </button>
          )}
          <p style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
            Menghapus permanen semua measurement batch, hasil kalkulasi, dan alert milik mesin DEMO ini saja -- tidak memengaruhi mesin lain.
          </p>
          {resetMessage && <div style={{ color: "var(--success)", fontSize: 12, marginTop: 4 }}>{resetMessage}</div>}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Enter a new measurement period</h2>
          {parameters.map((p) => (
            <div key={p.code} style={{ marginBottom: 10 }}>
              <label style={{ display: "block", fontSize: 13, marginBottom: 2 }}>
                {p.name} {p.is_required && <span style={{ color: "var(--error)" }}>*</span>}
                <span style={{ color: "var(--text-muted)" }}> ({p.category.toLowerCase()})</span>
              </label>
              <input
                type="number"
                step="any"
                disabled={p.input_method === "CALCULATED"}
                value={values[p.code] ?? ""}
                onChange={(e) => setValues((v) => ({ ...v, [p.code]: e.target.value }))}
                style={{ width: "100%", padding: 8, border: "1px solid var(--border)", borderRadius: 6 }}
              />
            </div>
          ))}
          <button
            onClick={createAndEnter}
            style={{ marginTop: 8, padding: "10px 16px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}
          >
            Validate &amp; Calculate
          </button>
          {message && <div style={{ color: "var(--success)", marginTop: 10, fontSize: 13 }}>{message}</div>}
          {error && <div style={{ color: "var(--error)", marginTop: 10, fontSize: 13 }}>{error}</div>}
        </div>

        <div>
          <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", marginBottom: 20 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Calculation results {activeBatch ? `-- ${activeBatch.code}` : ""}</h2>
            {results.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No results yet -- calculate a batch, or select one from history.</p>}
            {results.map((r) => (
              <div key={r.kpi_code} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--border)" }}>
                <span style={{ fontSize: 13 }}>{r.kpi_code.replace("BOILER_", "").replaceAll("_", " ")}</span>
                <span style={{ fontWeight: 600, fontSize: 13 }}>
                  {r.status === "CALCULATED" ? `${Number(r.value).toFixed(2)} ${r.unit}` : r.status}
                </span>
              </div>
            ))}
          </div>

          <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Measurement batch history</h2>
            {batches.map((b) => (
              <div key={b.id} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--border)" }}>
                <span style={{ fontSize: 13 }}>
                  {b.code} ({b.period_date}) -- {b.status}
                </span>
                <button onClick={() => viewBatchResults(b.id)} style={{ background: "none", border: "none", color: "var(--gold-bright)", cursor: "pointer", fontSize: 13 }}>
                  View results
                </button>
              </div>
            ))}
            {batches.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No batches yet.</p>}
          </div>
        </div>
      </div>

      <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", marginTop: 24 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>Event timeline</h2>
        <p style={{ color: "var(--text-muted)", fontSize: 12, marginBottom: 12 }}>
          Newest first. Populated by diagnostics raised/resolved and alert suppressions started/ended on this
          machine -- not retroactively backfilled with every alert or status change from before this feature existed.
        </p>
        {timeline.map((ev) => (
          <div key={ev.id} style={{ borderBottom: "1px solid var(--border)", padding: "8px 0", fontSize: 13 }}>
            <span style={{ fontSize: 11, padding: "2px 6px", borderRadius: 999, background: "var(--info-bg)", color: "var(--info)", marginRight: 8 }}>
              {ev.event_type}
            </span>
            <strong>{ev.title}</strong>
            <span style={{ color: "var(--text-muted)" }}> &middot; {new Date(ev.occurred_at).toLocaleString()}</span>
            {ev.description && <div style={{ color: "var(--text-muted)", marginTop: 2 }}>{ev.description}</div>}
          </div>
        ))}
        {timeline.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No events recorded yet for this machine.</p>}
      </div>
    </div>
  );
}
