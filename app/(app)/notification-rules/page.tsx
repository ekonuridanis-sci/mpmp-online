"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const SEVERITIES = ["WARNING", "CRITICAL"];
const CHANNELS = ["IN_APP", "EMAIL", "SMS", "WEBHOOK", "PUSH"];

export default function NotificationRulesPage() {
  const [machines, setMachines] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [machineId, setMachineId] = useState("");
  const [minimumSeverity, setMinimumSeverity] = useState("WARNING");
  const [channel, setChannel] = useState("IN_APP");
  const [recipients, setRecipients] = useState("");
  const [error, setError] = useState<string | null>(null);

  function load() {
    api.listNotificationRules().then(setRules).catch((e) => setError(e.message));
  }

  useEffect(() => {
    api.listMachines().then(setMachines);
    load();
  }, []);

  const machineLabel = (id: string | null) => {
    if (!id) return "-- whole organization --";
    const m = machines.find((m) => m.id === id);
    return m ? `${m.code} -- ${m.name}` : id.slice(0, 8);
  };

  async function create() {
    setError(null);
    try {
      await api.createNotificationRule({
        name, machine_id: machineId || undefined, minimum_severity: minimumSeverity, channel,
        recipients: recipients.split(",").map((r) => r.trim()).filter(Boolean),
      });
      setName(""); setRecipients("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function toggleEnabled(id: string, enabled: boolean) {
    await api.updateNotificationRule(id, { is_enabled: !enabled });
    load();
  }

  async function remove(id: string) {
    await api.deleteNotificationRule(id);
    load();
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Notification Rules</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        Who/what channel/what severity threshold would be notified -- configuration only. No SMTP, SMS, push or
        webhook sender exists anywhere in this ported platform, so creating a rule here never actually sends
        anything; IN_APP is the only channel that is genuinely &quot;delivered&quot;, by the rule itself being
        readable through this page.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 24 }}>
        <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New rule</h2>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Machine (optional -- blank applies org-wide)</label>
          <select value={machineId} onChange={(e) => setMachineId(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            <option value="">-- whole organization --</option>
            {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Minimum severity</label>
          <select value={minimumSeverity} onChange={(e) => setMinimumSeverity(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {SEVERITIES.map((s) => (<option key={s} value={s}>{s}</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Channel</label>
          <select value={channel} onChange={(e) => setChannel(e.target.value)} style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {CHANNELS.map((c) => (<option key={c} value={c}>{c}</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Recipients (comma-separated)</label>
          <input value={recipients} onChange={(e) => setRecipients(e.target.value)} placeholder="ops@example.com, +6281234..."
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <button onClick={create} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Create rule
          </button>
          {error && <div style={{ color: "var(--error)", marginTop: 8, fontSize: 13 }}>{error}</div>}
        </div>

        <div style={{ background: "var(--surface)", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px var(--shadow)", height: "fit-content" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
                <th style={{ padding: 12, fontSize: 13 }}>Name</th>
                <th style={{ padding: 12, fontSize: 13 }}>Scope</th>
                <th style={{ padding: 12, fontSize: 13 }}>Channel / Severity</th>
                <th style={{ padding: 12, fontSize: 13 }}>Recipients</th>
                <th style={{ padding: 12, fontSize: 13 }}></th>
              </tr>
            </thead>
            <tbody>
              {rules.map((n) => (
                <tr key={n.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: 12, fontSize: 13 }}>{n.name}</td>
                  <td style={{ padding: 12, fontSize: 13, color: "var(--text-muted)" }}>{machineLabel(n.machine_id)}</td>
                  <td style={{ padding: 12, fontSize: 13 }}>{n.channel} / {n.minimum_severity}+</td>
                  <td style={{ padding: 12, fontSize: 12, color: "var(--text-muted)" }}>{(n.recipients ?? []).join(", ")}</td>
                  <td style={{ padding: 12, whiteSpace: "nowrap" }}>
                    <button onClick={() => toggleEnabled(n.id, n.is_enabled)} style={{ background: "none", border: "1px solid var(--border)", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12, marginRight: 6 }}>
                      {n.is_enabled ? "Disable" : "Enable"}
                    </button>
                    <button onClick={() => remove(n.id)} style={{ background: "none", border: "1px solid var(--error)", color: "var(--error)", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {rules.length === 0 && (
                <tr><td colSpan={5} style={{ padding: 12, color: "var(--text-muted)", fontSize: 13 }}>No notification rules yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
