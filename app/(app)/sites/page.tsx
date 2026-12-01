"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function SitesPage() {
  const [sites, setSites] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function load() {
    api.listSites().then(setSites).catch((e) => setError(e.message));
  }

  useEffect(load, []);

  async function createSite() {
    setError(null);
    setMessage(null);
    try {
      await api.createSite({ name, code });
      setName("");
      setCode("");
      setMessage("Site created.");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function toggleStatus(s: any) {
    await api.updateSite(s.id, { status: s.status === "ACTIVE" ? "INACTIVE" : "ACTIVE" });
    load();
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 20 }}>Sites</h1>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 24 }}>
        <div style={{ background: "#fff", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px rgba(0,0,0,0.1)" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New site</h2>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Code</label>
          <input value={code} onChange={(e) => setCode(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }} />
          <button onClick={createSite} style={{ padding: "8px 14px", background: "#2563eb", color: "#fff", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Create site
          </button>
          {message && <div style={{ color: "#16a34a", marginTop: 8, fontSize: 13 }}>{message}</div>}
          {error && <div style={{ color: "#dc2626", marginTop: 8, fontSize: 13 }}>{error}</div>}
        </div>

        <div style={{ background: "#fff", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,0.1)", height: "fit-content" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "#f1f5f9", textAlign: "left" }}>
                <th style={{ padding: 12, fontSize: 13 }}>Name</th>
                <th style={{ padding: 12, fontSize: 13 }}>Code</th>
                <th style={{ padding: 12, fontSize: 13 }}>Status</th>
                <th style={{ padding: 12, fontSize: 13 }}></th>
              </tr>
            </thead>
            <tbody>
              {sites.map((s) => (
                <tr key={s.id} style={{ borderTop: "1px solid #e2e8f0" }}>
                  <td style={{ padding: 12, fontWeight: 600 }}>{s.name}</td>
                  <td style={{ padding: 12 }}>{s.code}</td>
                  <td style={{ padding: 12 }}>
                    <span style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, background: s.status === "ACTIVE" ? "#dcfce7" : "#fee2e2", color: s.status === "ACTIVE" ? "#166534" : "#991b1b" }}>
                      {s.status}
                    </span>
                  </td>
                  <td style={{ padding: 12 }}>
                    <button onClick={() => toggleStatus(s)} style={{ background: "none", border: "1px solid #cbd5e1", borderRadius: 4, padding: "3px 8px", cursor: "pointer", fontSize: 12 }}>
                      {s.status === "ACTIVE" ? "Deactivate" : "Reactivate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {sites.length === 0 && <p style={{ color: "#94a3b8", fontSize: 13, padding: 12 }}>No sites yet.</p>}
        </div>
      </div>
    </div>
  );
}
