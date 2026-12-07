"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function AreasPage() {
  const [areas, setAreas] = useState<any[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [siteId, setSiteId] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function load() {
    api.listAreas().then(setAreas).catch((e) => setError(e.message));
  }

  useEffect(() => {
    api.listSites().then((ss) => {
      setSites(ss);
      if (ss.length) setSiteId(ss[0].id);
    });
    load();
  }, []);

  const siteName = (id: string) => sites.find((s) => s.id === id)?.name ?? id;

  async function createArea() {
    setError(null);
    setMessage(null);
    try {
      await api.createArea({ site_id: siteId, name, code });
      setName("");
      setCode("");
      setMessage("Area created.");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 20 }}>Areas</h1>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 24 }}>
        <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New area</h2>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Site</label>
          <select value={siteId} onChange={(e) => setSiteId(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {sites.map((s) => (<option key={s.id} value={s.id}>{s.name}</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Code</label>
          <input value={code} onChange={(e) => setCode(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <button onClick={createArea} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Create area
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
                <th style={{ padding: 12, fontSize: 13 }}>Site</th>
                <th style={{ padding: 12, fontSize: 13 }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {areas.map((a) => (
                <tr key={a.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: 12, fontWeight: 600 }}>{a.name}</td>
                  <td style={{ padding: 12 }}>{a.code}</td>
                  <td style={{ padding: 12, fontSize: 13, color: "var(--text-muted)" }}>{siteName(a.site_id)}</td>
                  <td style={{ padding: 12 }}>
                    <span style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, background: a.status === "ACTIVE" ? "var(--success-bg)" : "var(--error-bg)", color: a.status === "ACTIVE" ? "var(--success)" : "var(--error)" }}>
                      {a.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {areas.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13, padding: 12 }}>No areas yet.</p>}
        </div>
      </div>
    </div>
  );
}
