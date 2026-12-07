"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const ALL_ROLES = ["SUPER_ADMIN", "ORG_ADMIN", "ENGINEER", "OPERATOR", "MAINTENANCE", "VIEWER"];

export default function UsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [roles, setRoles] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Admin password reset (batch 16)
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");

  function load() {
    api.listUsers().then(setUsers).catch((e) => setError(e.message));
  }

  useEffect(load, []);

  function toggleRole(code: string) {
    setRoles((r) => (r.includes(code) ? r.filter((c) => c !== code) : [...r, code]));
  }

  async function createUser() {
    setError(null);
    setMessage(null);
    try {
      await api.createUser({ email, full_name: fullName, password, role_names: roles });
      setEmail("");
      setFullName("");
      setPassword("");
      setRoles([]);
      setMessage("User created.");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function toggleActive(u: any) {
    await api.updateUser(u.id, { is_active: !u.is_active });
    load();
  }

  async function submitResetPassword(userId: string) {
    setError(null);
    setMessage(null);
    try {
      await api.resetUserPassword(userId, resetPassword);
      setResetTargetId(null);
      setResetPassword("");
      setMessage("Password reset. All of that user's sessions have been signed out.");
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 20 }}>Users</h1>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 24 }}>
        <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New user</h2>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Email</label>
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email"
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Full name</label>
          <input value={fullName} onChange={(e) => setFullName(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Password</label>
          <input value={password} onChange={(e) => setPassword(e.target.value)} type="password"
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 6 }}>Roles</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
            {ALL_ROLES.map((code) => (
              <label key={code} style={{ fontSize: 13, display: "flex", alignItems: "center", gap: 4, border: "1px solid var(--border)", borderRadius: 6, padding: "4px 8px" }}>
                <input type="checkbox" checked={roles.includes(code)} onChange={() => toggleRole(code)} />
                {code}
              </label>
            ))}
          </div>
          <button onClick={createUser} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Create user
          </button>
          {message && <div style={{ color: "var(--success)", marginTop: 8, fontSize: 13 }}>{message}</div>}
          {error && <div style={{ color: "var(--error)", marginTop: 8, fontSize: 13 }}>{error}</div>}
        </div>

        <div style={{ background: "var(--surface)", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px var(--shadow)", height: "fit-content" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
                <th style={{ padding: 12, fontSize: 13 }}>Email</th>
                <th style={{ padding: 12, fontSize: 13 }}>Full name</th>
                <th style={{ padding: 12, fontSize: 13 }}>Roles</th>
                <th style={{ padding: 12, fontSize: 13 }}>Active</th>
                <th style={{ padding: 12, fontSize: 13 }}></th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: 12 }}>{u.email}</td>
                  <td style={{ padding: 12 }}>{u.full_name}</td>
                  <td style={{ padding: 12, fontSize: 13, color: "var(--text-muted)" }}>{u.roles?.join(", ")}</td>
                  <td style={{ padding: 12 }}>
                    <span style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, background: u.is_active ? "var(--success-bg)" : "var(--error-bg)", color: u.is_active ? "var(--success)" : "var(--error)" }}>
                      {u.is_active ? "Active" : "Disabled"}
                    </span>
                  </td>
                  <td style={{ padding: 12 }}>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <button onClick={() => toggleActive(u)} style={{ background: "none", border: "1px solid var(--border)", borderRadius: 4, padding: "3px 8px", cursor: "pointer", fontSize: 12 }}>
                        {u.is_active ? "Disable" : "Enable"}
                      </button>
                      <button
                        onClick={() => { setResetTargetId(resetTargetId === u.id ? null : u.id); setResetPassword(""); }}
                        style={{ background: "none", border: "1px solid var(--border)", borderRadius: 4, padding: "3px 8px", cursor: "pointer", fontSize: 12 }}
                      >
                        Reset password
                      </button>
                    </div>
                    {resetTargetId === u.id && (
                      <div style={{ display: "flex", gap: 6, marginTop: 8, alignItems: "center" }}>
                        <input
                          type="password"
                          placeholder="New password"
                          value={resetPassword}
                          onChange={(e) => setResetPassword(e.target.value)}
                          style={{ padding: 6, border: "1px solid var(--border)", borderRadius: 6, fontSize: 12, width: 160 }}
                        />
                        <button onClick={() => submitResetPassword(u.id)} style={{ background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}>
                          Set
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {users.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13, padding: 12 }}>No users yet.</p>}
        </div>
      </div>
    </div>
  );
}
