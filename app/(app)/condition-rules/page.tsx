"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const RULE_TYPES = ["LIMIT", "RANGE", "TREND", "PERSISTENCE"];
const CONDITION_STATUSES = ["NORMAL", "ABNORMAL", "DEGRADING", "WARNING", "CRITICAL", "INSPECTION_RECOMMENDED", "MAINTENANCE_RECOMMENDED"];
const ALERT_SEVERITIES = ["INFO", "WARNING", "HIGH", "CRITICAL"];

export default function ConditionRulesPage() {
  const [machineTypes, setMachineTypes] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [machineTypeId, setMachineTypeId] = useState("");
  const [targetCode, setTargetCode] = useState("");
  const [ruleType, setRuleType] = useState("LIMIT");
  const [warningThreshold, setWarningThreshold] = useState("");
  const [criticalThreshold, setCriticalThreshold] = useState("");
  const [resultingStatus, setResultingStatus] = useState("WARNING");
  const [alertSeverity, setAlertSeverity] = useState("WARNING");
  const [error, setError] = useState<string | null>(null);

  function load() {
    api.listConditionRules().then(setRules).catch((e) => setError(e.message));
  }

  useEffect(() => {
    api.listMachineTypes().then((ts) => {
      setMachineTypes(ts);
      if (ts.length) setMachineTypeId(ts[0].id);
    });
    load();
  }, []);

  const typeLabel = (id: string) => machineTypes.find((t) => t.id === id)?.name ?? id;

  async function createRule() {
    setError(null);
    try {
      await api.createConditionRule({
        code, name, machine_type_id: machineTypeId, target_code: targetCode, rule_type: ruleType,
        warning_threshold: warningThreshold ? Number(warningThreshold) : undefined,
        critical_threshold: criticalThreshold ? Number(criticalThreshold) : undefined,
        resulting_status: resultingStatus, alert_severity: alertSeverity,
      });
      setCode(""); setName(""); setTargetCode(""); setWarningThreshold(""); setCriticalThreshold("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function toggleEnabled(r: any) {
    await api.updateConditionRule(r.id, { is_enabled: !r.is_enabled });
    load();
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Condition Rules</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        Standalone threshold definitions per machine type. This ported platform does not run the original&apos;s
        automatic condition-assessment scoring engine -- rules here document the thresholds and are not yet
        wired into a live alert-raising pipeline.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 24 }}>
        <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New condition rule</h2>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Code</label>
          <input value={code} onChange={(e) => setCode(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Machine type</label>
          <select value={machineTypeId} onChange={(e) => setMachineTypeId(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {machineTypes.map((t) => (<option key={t.id} value={t.id}>{t.code} -- {t.name}</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Target parameter code</label>
          <input value={targetCode} onChange={(e) => setTargetCode(e.target.value)} placeholder="e.g. BEARING_TEMP"
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Rule type</label>
          <select value={ruleType} onChange={(e) => setRuleType(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {RULE_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
          </select>
          <div style={{ display: "flex", gap: 8 }}>
            <div>
              <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Warning threshold</label>
              <input type="number" value={warningThreshold} onChange={(e) => setWarningThreshold(e.target.value)}
                style={{ padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6, width: 120 }} />
            </div>
            <div>
              <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Critical threshold</label>
              <input type="number" value={criticalThreshold} onChange={(e) => setCriticalThreshold(e.target.value)}
                style={{ padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6, width: 120 }} />
            </div>
          </div>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Resulting status</label>
          <select value={resultingStatus} onChange={(e) => setResultingStatus(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {CONDITION_STATUSES.map((s) => (<option key={s} value={s}>{s}</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Alert severity</label>
          <select value={alertSeverity} onChange={(e) => setAlertSeverity(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {ALERT_SEVERITIES.map((s) => (<option key={s} value={s}>{s}</option>))}
          </select>
          <button onClick={createRule} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Create condition rule
          </button>
          {error && <div style={{ color: "var(--error)", marginTop: 8, fontSize: 13 }}>{error}</div>}
        </div>

        <div style={{ background: "var(--surface)", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px var(--shadow)", height: "fit-content" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
                <th style={{ padding: 12, fontSize: 13 }}>Code / Name</th>
                <th style={{ padding: 12, fontSize: 13 }}>Machine type</th>
                <th style={{ padding: 12, fontSize: 13 }}>Target / Type</th>
                <th style={{ padding: 12, fontSize: 13 }}>Resulting status</th>
                <th style={{ padding: 12, fontSize: 13 }}>Status</th>
                <th style={{ padding: 12, fontSize: 13 }}></th>
              </tr>
            </thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: 12 }}>
                    <div style={{ fontWeight: 600 }}>{r.name}</div>
                    <div style={{ fontFamily: "monospace", fontSize: 12, color: "var(--text-muted)" }}>{r.code}</div>
                  </td>
                  <td style={{ padding: 12, fontSize: 13, color: "var(--text-muted)" }}>{typeLabel(r.machine_type_id)}</td>
                  <td style={{ padding: 12, fontSize: 13 }}>{r.target_code} / {r.rule_type}</td>
                  <td style={{ padding: 12, fontSize: 13 }}>{r.resulting_status}</td>
                  <td style={{ padding: 12 }}>
                    <span style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, background: r.is_enabled ? "var(--success-bg)" : "var(--error-bg)", color: r.is_enabled ? "var(--success)" : "var(--error)" }}>
                      {r.is_enabled ? "ENABLED" : "DISABLED"}
                    </span>
                  </td>
                  <td style={{ padding: 12 }}>
                    <button onClick={() => toggleEnabled(r)} style={{ background: "none", border: "1px solid var(--border)", borderRadius: 4, padding: "3px 8px", cursor: "pointer", fontSize: 12 }}>
                      {r.is_enabled ? "Disable" : "Enable"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rules.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13, padding: 12 }}>No condition rules yet.</p>}
        </div>
      </div>
    </div>
  );
}
