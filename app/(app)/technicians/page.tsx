"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const SKILL_LEVELS = ["APPRENTICE", "TECHNICIAN", "SENIOR_TECHNICIAN", "SPECIALIST", "SUPERVISOR"];

export default function TechniciansPage() {
  const [technicians, setTechnicians] = useState<any[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [team, setTeam] = useState("");
  const [skillLevel, setSkillLevel] = useState("TECHNICIAN");
  const [error, setError] = useState<string | null>(null);

  function load() {
    api.listTechnicians().then(setTechnicians).catch((e) => setError(e.message));
  }

  useEffect(load, []);

  async function createTechnician() {
    setError(null);
    try {
      await api.createTechnician({ code, name, team: team || undefined, skill_level: skillLevel });
      setCode("");
      setName("");
      setTeam("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 20 }}>Technicians</h1>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 24 }}>
        <div style={{ background: "#fff", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px rgba(0,0,0,0.1)" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New technician</h2>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Code</label>
          <input value={code} onChange={(e) => setCode(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Team</label>
          <input value={team} onChange={(e) => setTeam(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Skill level</label>
          <select value={skillLevel} onChange={(e) => setSkillLevel(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }}>
            {SKILL_LEVELS.map((s) => (<option key={s} value={s}>{s}</option>))}
          </select>
          <button onClick={createTechnician} style={{ padding: "8px 14px", background: "#2563eb", color: "#fff", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Create technician
          </button>
          {error && <div style={{ color: "#dc2626", marginTop: 8, fontSize: 13 }}>{error}</div>}
        </div>

        <div style={{ background: "#fff", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,0.1)", height: "fit-content" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "#f1f5f9", textAlign: "left" }}>
                <th style={{ padding: 12, fontSize: 13 }}>Code</th>
                <th style={{ padding: 12, fontSize: 13 }}>Name</th>
                <th style={{ padding: 12, fontSize: 13 }}>Team</th>
                <th style={{ padding: 12, fontSize: 13 }}>Skill level</th>
              </tr>
            </thead>
            <tbody>
              {technicians.map((t) => (
                <tr key={t.id} style={{ borderTop: "1px solid #e2e8f0" }}>
                  <td style={{ padding: 12, fontFamily: "monospace", fontSize: 13 }}>{t.code}</td>
                  <td style={{ padding: 12, fontWeight: 600 }}>{t.name}</td>
                  <td style={{ padding: 12, fontSize: 13, color: "#64748b" }}>{t.team ?? "--"}</td>
                  <td style={{ padding: 12, fontSize: 13 }}>{t.skill_level}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {technicians.length === 0 && <p style={{ color: "#94a3b8", fontSize: 13, padding: 12 }}>No technicians yet.</p>}
        </div>
      </div>
    </div>
  );
}
