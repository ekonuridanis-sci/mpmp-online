"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const DIRECTIONS = ["ABOVE", "BELOW"];

export default function AlertRulesPage() {
  const [rules, setRules] = useState<any[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [kpiCode, setKpiCode] = useState("");
  const [direction, setDirection] = useState("ABOVE");
  const [warningThreshold, setWarningThreshold] = useState("");
  const [criticalThreshold, setCriticalThreshold] = useState("");
  const [error, setError] = useState<string | null>(null);

  function load() {
    api.listAlertRules().then(setRules).catch((e) => setError(e.message));
  }

  useEffect(load, []);

  async function createRule() {
    setError(null);
    try {
      await api.createAlertRule({
        code, name, kpi_code: kpiCode, direction,
        warning_threshold: warningThreshold ? Number(warningThreshold) : undefined,
        critical_threshold: criticalThreshold ? Number(criticalThreshold) : undefined,
      });
      setCode(""); setName(""); setKpiCode(""); setWarningThreshold(""); setCriticalThreshold("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function toggleActive(r: any) {
    await api.updateAlertRule(r.id, { is_active: !r.is_active });
    load();
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 20 }}>Alert Rules</h1>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 24 }}>
        <div style={{ background: "#fff", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px rgba(0,0,0,0.1)" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New alert rule</h2>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Code</label>
          <input value={code} onChange={(e) => setCode(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>KPI code</label>
          <input value={kpiCode} onChange={(e) => setKpiCode(e.target.value)} placeholder="e.g. BOILER_EFFICIENCY"
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Direction</label>
          <select value={direction} onChange={(e) => setDirection(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }}>
            {DIRECTIONS.map((d) => (<option key={d} value={d}>{d}</option>))}
          </select>
          <div style={{ display: "flex", gap: 8 }}>
            <div>
              <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Warning threshold</label>
              <input type="number" value={warningThreshold} onChange={(e) => setWarningThreshold(e.target.value)}
                style={{ padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6, width: 130 }} />
            </div>
            <div>
              <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Critical threshold</label>
              <input type="number" value={criticalThreshold} onChange={(e) => setCriticalThreshold(e.target.value)}
                style={{ padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6, width: 130 }} />
            </div>
          </div>
          <button onClick={createRule} style={{ padding: "8px 14px", background: "#2563eb", color: "#fff", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Create alert rule
          </button>
          {error && <div style={{ color: "#dc2626", marginTop: 8, fontSize: 13 }}>{error}</div>}
        </div>

        <div style={{ background: "#fff", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,0.1)", height: "fit-content" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "#f1f5f9", textAlign: "left" }}>
                <th style={{ padding: 12, fontSize: 13 }}>Code</th>
                <th style={{ padding: 12, fontSize: 13 }}>Name</th>
                <th style={{ padding: 12, fontSize: 13 }}>KPI / Direction</th>
                <th style={{ padding: 12, fontSize: 13 }}>Thresholds</th>
                <th style={{ padding: 12, fontSize: 13 }}>Status</th>
                <th style={{ padding: 12, fontSize: 13 }}></th>
              </tr>
            </thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.id} style={{ borderTop: "1px solid #e2e8f0" }}>
                  <td style={{ padding: 12, fontFamily: "monospace", fontSize: 13 }}>{r.code}</td>
                  <td style={{ padding: 12, fontWeight: 600 }}>{r.name}</td>
                  <td style={{ padding: 12, fontSize: 13, color: "#64748b" }}>{r.kpi_code} / {r.direction}</td>
                  <td style={{ padding: 12, fontSize: 13 }}>W: {r.warning_threshold ?? "--"} / C: {r.critical_threshold ?? "--"}</td>
                  <td style={{ padding: 12 }}>
                    <span style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, background: r.is_active ? "#ecfdf5" : "#fef2f2", color: r.is_active ? "#047857" : "#b91c1c" }}>
                      {r.is_active ? "ACTIVE" : "INACTIVE"}
                    </span>
                  </td>
                  <td style={{ padding: 12 }}>
                    <button onClick={() => toggleActive(r)} style={{ background: "none", border: "1px solid #cbd5e1", borderRadius: 4, padding: "3px 8px", cursor: "pointer", fontSize: 12 }}>
                      {r.is_active ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rules.length === 0 && <p style={{ color: "#94a3b8", fontSize: 13, padding: 12 }}>No alert rules yet.</p>}
        </div>
      </div>
    </div>
  );
}
