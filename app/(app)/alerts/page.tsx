"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const SEVERITY_COLOR: Record<string, string> = {
  CRITICAL: "#dc2626",
  WARNING: "#d97706",
};

export default function AlertsPage() {
  const [alerts, setAlerts] = useState<any[]>([]);
  const [filter, setFilter] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  function load() {
    api.listAlerts(filter || undefined).then(setAlerts).catch((e) => setError(e.message));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  async function ack(id: string) {
    await api.acknowledgeAlert(id);
    load();
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 20 }}>Alerts</h1>
      <div style={{ marginBottom: 16 }}>
        {["", "OPEN", "ACKNOWLEDGED", "RESOLVED"].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            style={{
              marginRight: 8, padding: "6px 12px", borderRadius: 6, border: "1px solid #cbd5e1",
              background: filter === s ? "#2563eb" : "#fff", color: filter === s ? "#fff" : "#334155", cursor: "pointer",
            }}
          >
            {s || "All"}
          </button>
        ))}
      </div>
      {error && <div style={{ color: "#dc2626" }}>{error}</div>}
      <div style={{ background: "#fff", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,0.1)" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "#f1f5f9", textAlign: "left" }}>
              <th style={{ padding: 12, fontSize: 13 }}>Severity</th>
              <th style={{ padding: 12, fontSize: 13 }}>Machine</th>
              <th style={{ padding: 12, fontSize: 13 }}>Rule</th>
              <th style={{ padding: 12, fontSize: 13 }}>Message</th>
              <th style={{ padding: 12, fontSize: 13 }}>Status</th>
              <th style={{ padding: 12, fontSize: 13 }}>Raised</th>
              <th style={{ padding: 12, fontSize: 13 }}></th>
            </tr>
          </thead>
          <tbody>
            {alerts.map((a) => (
              <tr key={a.id} style={{ borderTop: "1px solid #e2e8f0" }}>
                <td style={{ padding: 12 }}>
                  <span style={{ color: SEVERITY_COLOR[a.severity] || "#334155", fontWeight: 700, fontSize: 13 }}>{a.severity}</span>
                </td>
                <td style={{ padding: 12, fontSize: 13 }}>{a.machine_code}</td>
                <td style={{ padding: 12, fontSize: 13 }}>{a.rule_name}</td>
                <td style={{ padding: 12, fontSize: 13 }}>{a.message}</td>
                <td style={{ padding: 12, fontSize: 13 }}>{a.status}</td>
                <td style={{ padding: 12, fontSize: 12, color: "#64748b" }}>{new Date(a.raised_at).toLocaleString()}</td>
                <td style={{ padding: 12 }}>
                  {a.status === "OPEN" && (
                    <button onClick={() => ack(a.id)} style={{ background: "none", border: "1px solid #cbd5e1", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}>
                      Acknowledge
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {alerts.length === 0 && (
              <tr>
                <td colSpan={7} style={{ padding: 20, textAlign: "center", color: "#94a3b8", fontSize: 13 }}>
                  No alerts.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
