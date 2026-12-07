"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function OrganizationsPage() {
  const [orgs, setOrgs] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function load() {
    api.listOrganizations().then(setOrgs).catch((e) => setError(e.message));
  }

  useEffect(load, []);

  async function createOrganization() {
    setError(null);
    setMessage(null);
    try {
      await api.createOrganization({ name, code });
      setName("");
      setCode("");
      setMessage("Organization created.");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function toggleStatus(o: any) {
    await api.updateOrganization(o.id, { status: o.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE" });
    load();
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 20 }}>Organizations</h1>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 24 }}>
        <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New organization</h2>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Code</label>
          <input value={code} onChange={(e) => setCode(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <button onClick={createOrganization} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Create organization
          </button>
          {message && <div style={{ color: "var(--success)", marginTop: 8, fontSize: 13 }}>{message}</div>}
          {error && <div style={{ color: "var(--error)", marginTop: 8, fontSize: 13 }}>{error}</div>}
        </div>

        <div style={{ background: "var(--surface)", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px var(--shadow)", height: "fit-content" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
                <th style={{ padding: 12, fontSize: 13 }}>Name</th>
                <th style={{ padding: 12, fontSize: 13 }}>Code</th>
                <th style={{ padding: 12, fontSize: 13 }}>Status</th>
                <th style={{ padding: 12, fontSize: 13 }}></th>
              </tr>
            </thead>
            <tbody>
              {orgs.map((o) => (
                <tr key={o.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: 12, fontWeight: 600 }}>{o.name}</td>
                  <td style={{ padding: 12 }}>{o.code}</td>
                  <td style={{ padding: 12 }}>
                    <span style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, background: o.status === "ACTIVE" ? "var(--success-bg)" : "var(--error-bg)", color: o.status === "ACTIVE" ? "var(--success)" : "var(--error)" }}>
                      {o.status}
                    </span>
                  </td>
                  <td style={{ padding: 12 }}>
                    <button onClick={() => toggleStatus(o)} style={{ background: "none", border: "1px solid var(--border)", borderRadius: 4, padding: "3px 8px", cursor: "pointer", fontSize: 12 }}>
                      {o.status === "ACTIVE" ? "Suspend" : "Reactivate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {orgs.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13, padding: 12 }}>No organizations yet.</p>}
        </div>
      </div>
    </div>
  );
}
