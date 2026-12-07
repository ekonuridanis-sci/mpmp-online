"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function ManualOverridesPage() {
  const [machines, setMachines] = useState<any[]>([]);
  const [parameters, setParameters] = useState<any[]>([]);
  const [overrides, setOverrides] = useState<any[]>([]);
  const [machineId, setMachineId] = useState("");
  const [parameterId, setParameterId] = useState("");
  const [originalValue, setOriginalValue] = useState("");
  const [overrideValue, setOverrideValue] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  function load() {
    api.listManualOverrides().then(setOverrides).catch((e) => setError(e.message));
  }

  useEffect(() => {
    api.listMachines().then((ms) => {
      setMachines(ms);
      if (ms.length) setMachineId(ms[0].id);
    });
    load();
  }, []);

  useEffect(() => {
    if (!machineId) return;
    api.listMachineParameters(machineId).then((ps) => {
      setParameters(ps);
      if (ps.length) setParameterId(ps[0].id);
    });
  }, [machineId]);

  const machineLabel = (id: string) => {
    const m = machines.find((m) => m.id === id);
    return m ? `${m.code} -- ${m.name}` : id;
  };
  const parameterLabel = (id: string) => parameters.find((p) => p.id === id)?.name ?? id;

  async function createOverride() {
    setError(null);
    try {
      await api.createManualOverride({
        machine_id: machineId, parameter_id: parameterId,
        original_value: originalValue ? Number(originalValue) : undefined,
        override_value: Number(overrideValue), reason,
      });
      setOriginalValue(""); setOverrideValue(""); setReason("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function revoke(id: string) {
    await api.revokeManualOverride(id);
    load();
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Manual Overrides</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        A logged override decision. Creating one here does not back-write a quality flag onto any live
        measurement -- it is a standalone audit record, not a data-pipeline hook.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 24 }}>
        <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New override</h2>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Machine</label>
          <select value={machineId} onChange={(e) => setMachineId(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Parameter</label>
          <select value={parameterId} onChange={(e) => setParameterId(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {parameters.map((p) => (<option key={p.id} value={p.id}>{p.code} -- {p.name}</option>))}
          </select>
          <div style={{ display: "flex", gap: 8 }}>
            <div>
              <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Original value</label>
              <input type="number" value={originalValue} onChange={(e) => setOriginalValue(e.target.value)}
                style={{ padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6, width: 130 }} />
            </div>
            <div>
              <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Override value</label>
              <input type="number" value={overrideValue} onChange={(e) => setOverrideValue(e.target.value)}
                style={{ padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6, width: 130 }} />
            </div>
          </div>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Reason</label>
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <button onClick={createOverride} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Create override
          </button>
          {error && <div style={{ color: "var(--error)", marginTop: 8, fontSize: 13 }}>{error}</div>}
        </div>

        <div style={{ background: "var(--surface)", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px var(--shadow)", height: "fit-content" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
                <th style={{ padding: 12, fontSize: 13 }}>Machine</th>
                <th style={{ padding: 12, fontSize: 13 }}>Parameter</th>
                <th style={{ padding: 12, fontSize: 13 }}>Value</th>
                <th style={{ padding: 12, fontSize: 13 }}>Reason</th>
                <th style={{ padding: 12, fontSize: 13 }}>Status</th>
                <th style={{ padding: 12, fontSize: 13 }}></th>
              </tr>
            </thead>
            <tbody>
              {overrides.map((o) => (
                <tr key={o.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: 12, fontSize: 13 }}>{machineLabel(o.machine_id)}</td>
                  <td style={{ padding: 12, fontSize: 13, fontFamily: "monospace" }} title={o.parameter_id}>
                    {parameters.some((p) => p.id === o.parameter_id) ? parameterLabel(o.parameter_id) : `${o.parameter_id.slice(0, 8)}...`}
                  </td>
                  <td style={{ padding: 12, fontSize: 13 }}>{o.original_value ?? "--"} &rarr; {o.override_value}</td>
                  <td style={{ padding: 12, fontSize: 13, color: "var(--text-muted)" }}>{o.reason}</td>
                  <td style={{ padding: 12 }}>
                    <span style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, background: o.status === "ACTIVE" ? "var(--success-bg)" : "var(--border)", color: o.status === "ACTIVE" ? "var(--success)" : "var(--text-muted)" }}>
                      {o.status}
                    </span>
                  </td>
                  <td style={{ padding: 12 }}>
                    {o.status === "ACTIVE" && (
                      <button onClick={() => revoke(o.id)} style={{ background: "none", border: "1px solid var(--error)", color: "var(--error)", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}>
                        Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {overrides.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13, padding: 12 }}>No manual overrides yet.</p>}
        </div>
      </div>
    </div>
  );
}
