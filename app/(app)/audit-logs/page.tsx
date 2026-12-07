"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [actionFilter, setActionFilter] = useState("");
  const [entityFilter, setEntityFilter] = useState("");

  useEffect(() => {
    api.listAuditLogs(200).then(setLogs).catch((e) => setError(e.message));
  }, []);

  const filtered = logs.filter(
    (l) =>
      (!actionFilter || l.action === actionFilter) &&
      (!entityFilter || l.entity_type.toLowerCase().includes(entityFilter.toLowerCase()))
  );
  const actions = Array.from(new Set(logs.map((l) => l.action)));

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Audit Trail</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        Read-only, append-only log of create/update/delete actions. Logging is currently wired into the data
        source and data tag routes added in this batch -- it is not yet retroactively applied across every route
        in the platform, which the original also does inconsistently on a per-module basis.
      </p>

      <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
        <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6 }}>
          <option value="">All actions</option>
          {actions.map((a) => (<option key={a} value={a}>{a}</option>))}
        </select>
        <input
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          placeholder="Filter by entity type..."
          style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6, flex: 1, maxWidth: 240 }}
        />
      </div>
      {error && <div style={{ color: "var(--error)", marginBottom: 12, fontSize: 13 }}>{error}</div>}

      <div style={{ background: "var(--surface)", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px var(--shadow)" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
              <th style={{ padding: 12, fontSize: 13 }}>Timestamp</th>
              <th style={{ padding: 12, fontSize: 13 }}>Actor</th>
              <th style={{ padding: 12, fontSize: 13 }}>Action</th>
              <th style={{ padding: 12, fontSize: 13 }}>Entity</th>
              <th style={{ padding: 12, fontSize: 13 }}>Reason</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((l) => (
              <tr key={l.id} style={{ borderTop: "1px solid var(--border)" }}>
                <td style={{ padding: 12, fontSize: 13, color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                  {new Date(l.timestamp).toLocaleString()}
                </td>
                <td style={{ padding: 12, fontSize: 13 }}>{l.actor_id ? l.actor_id.slice(0, 8) : "system"}</td>
                <td style={{ padding: 12, fontSize: 13 }}>
                  <span style={{
                    fontSize: 11, padding: "2px 8px", borderRadius: 999,
                    background: l.action === "delete" ? "var(--error-bg)" : l.action === "update" ? "var(--warning-bg)" : "var(--success-bg)",
                    color: l.action === "delete" ? "var(--error)" : l.action === "update" ? "var(--warning)" : "var(--success)",
                  }}>
                    {l.action}
                  </span>
                </td>
                <td style={{ padding: 12, fontSize: 13, color: "var(--text-muted)" }}>
                  {l.entity_type} <span style={{ fontFamily: "monospace", color: "var(--text-muted)" }}>{l.entity_id ? l.entity_id.slice(0, 8) : ""}</span>
                </td>
                <td style={{ padding: 12, fontSize: 13, color: "var(--text-muted)" }}>{l.reason ?? "--"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13, padding: 12 }}>No audit log entries yet.</p>}
      </div>
    </div>
  );
}
