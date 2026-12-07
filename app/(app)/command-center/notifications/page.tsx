"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const btnStyle = { padding: "6px 10px", background: "var(--surface-active)", color: "var(--text-primary)", border: "none", borderRadius: 6, fontSize: 12, cursor: "pointer" } as const;
const ghostBtnStyle = { ...btnStyle, background: "var(--surface)", color: "var(--text-primary)", border: "1px solid var(--border)" };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", marginBottom: 20 }}>
      <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>{title}</h2>
      {children}
    </div>
  );
}

// Only IN_APP notifications are ever created in this checkout -- there is
// no outbound send infrastructure of any kind for EMAIL/SMS/PUSH/WEBHOOK,
// so this page (reading real rows this user was actually notified
// through) is the complete, honest picture, not a preview of a larger
// system.
export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function load() { api.listNotifications(unreadOnly).then(setNotifications).catch((e) => setError(e.message)); }
  useEffect(load, [unreadOnly]);

  async function markRead(id: string) {
    try { await api.markNotificationRead(id); load(); } catch (e: any) { setError(e.message); }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Notifications</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        In-app only -- this checkout has no email/SMS/push/webhook sending infrastructure, so nothing is ever
        dispatched on those channels.
      </p>
      {error && <div style={{ color: "var(--error)", marginBottom: 12, fontSize: 13 }}>{error}</div>}

      <Section title="Your notifications">
        <label style={{ fontSize: 12, display: "flex", gap: 4, alignItems: "center", marginBottom: 12 }}>
          <input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} />
          Unread only
        </label>
        {notifications.map((n) => (
          <div key={n.id} style={{ fontSize: 13, color: n.read_at ? "var(--text-muted)" : "var(--text-primary)", borderBottom: "1px solid var(--border)", padding: "8px 0", display: "flex", justifyContent: "space-between", alignItems: "start" }}>
            <div>
              <strong>{n.title}</strong> <span style={{ fontSize: 11, color: "var(--text-muted)" }}>({n.event_type})</span>
              {n.body && <p style={{ color: "var(--text-muted)", marginTop: 4 }}>{n.body}</p>}
              <div style={{ color: "var(--text-muted)", fontSize: 11 }}>{new Date(n.created_at).toLocaleString()}</div>
            </div>
            {!n.read_at && <button onClick={() => markRead(n.id)} style={ghostBtnStyle}>Mark read</button>}
          </div>
        ))}
        {notifications.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No notifications.</p>}
      </Section>
    </div>
  );
}
