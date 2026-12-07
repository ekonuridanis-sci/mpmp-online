"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const btnStyle = { padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600, cursor: "pointer" } as const;
const ghostBtnStyle = { padding: "6px 10px", background: "var(--surface)", color: "var(--text-primary)", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12, cursor: "pointer" } as const;
const inputStyle = { width: "100%", padding: 8, border: "1px solid var(--border)", borderRadius: 6, marginBottom: 10 } as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", marginBottom: 20, maxWidth: 560 }}>
      <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>{title}</h2>
      {children}
    </div>
  );
}

// Authentication & Session Security (batch 15). Self-service only -- a
// user manages their OWN MFA enrollment and OWN active sessions here.
export default function AccountSecurityPage() {
  const [mfaStatus, setMfaStatus] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<{ secret: string; qr_code_data_url: string } | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [disablePassword, setDisablePassword] = useState("");
  const [sessions, setSessions] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // Change password (batch 16)
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  function load() {
    api.mfaStatus().then((r) => setMfaStatus(r.status)).catch((e) => setError(e.message));
    api.listSessions().then(setSessions).catch((e) => setError(e.message));
  }
  useEffect(load, []);

  function flash(msg: string) { setInfo(msg); setError(null); }
  function fail(e: any) { setError(e.message ?? String(e)); setInfo(null); }

  async function startEnroll() {
    try {
      const r = await api.mfaEnroll();
      setEnrollment(r);
      setRecoveryCodes(null);
      setError(null);
    } catch (e: any) { fail(e); }
  }

  async function submitVerify() {
    if (!verifyCode) return;
    try {
      const r = await api.mfaVerify(verifyCode);
      setRecoveryCodes(r.recovery_codes);
      setEnrollment(null);
      setVerifyCode("");
      setMfaStatus(r.status);
      flash("Two-factor authentication is now active.");
    } catch (e: any) { fail(e); }
  }

  async function submitDisable() {
    if (!disablePassword) return;
    try {
      await api.mfaDisable(disablePassword);
      setDisablePassword("");
      setMfaStatus("NONE");
      flash("Two-factor authentication disabled.");
    } catch (e: any) { fail(e); }
  }

  async function revoke(id: string) {
    try { await api.revokeSession(id); load(); } catch (e: any) { fail(e); }
  }

  async function submitChangePassword() {
    if (newPassword !== confirmPassword) {
      fail({ message: "New password and confirmation do not match" });
      return;
    }
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      flash("Password changed. Your other sessions have been signed out; this one stays signed in.");
    } catch (e: any) { fail(e); }
  }

  async function revokeOthers() {
    try {
      const r = await api.revokeOtherSessions();
      flash(`Revoked ${r.revoked_count} other session(s).`);
      load();
    } catch (e: any) { fail(e); }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>My Account Security</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16, maxWidth: 560 }}>
        Two-factor authentication and active sessions for your own account only.
      </p>
      {error && <div style={{ color: "var(--error)", marginBottom: 12, fontSize: 13 }}>{error}</div>}
      {info && <div style={{ color: "var(--success)", marginBottom: 12, fontSize: 13 }}>{info}</div>}

      <Section title="Change password">
        <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Current password</label>
        <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} style={inputStyle} />
        <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>New password</label>
        <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} style={inputStyle} />
        <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Confirm new password</label>
        <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} style={inputStyle} />
        <button onClick={submitChangePassword} style={btnStyle}>Change password</button>
      </Section>

      <Section title="Two-factor authentication (TOTP)">
        {recoveryCodes ? (
          <div>
            <p style={{ fontSize: 13, color: "var(--warning)", background: "var(--warning-bg)", border: "1px solid var(--warning)", borderRadius: 8, padding: 12, marginBottom: 10 }}>
              Save these recovery codes now -- each works once, and this is the only time they are shown. Use one if you lose access to your authenticator app.
            </p>
            <div style={{ fontFamily: "monospace", fontSize: 14, background: "var(--surface-hover)", padding: 12, borderRadius: 8, marginBottom: 10 }}>
              {recoveryCodes.map((c) => (<div key={c}>{c}</div>))}
            </div>
            <button onClick={() => setRecoveryCodes(null)} style={ghostBtnStyle}>I&rsquo;ve saved these</button>
          </div>
        ) : mfaStatus === "ACTIVE" ? (
          <div>
            <p style={{ fontSize: 13, color: "var(--success)", marginBottom: 10 }}>Two-factor authentication is enabled on your account.</p>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Current password (required to disable)</label>
            <input type="password" value={disablePassword} onChange={(e) => setDisablePassword(e.target.value)} style={inputStyle} />
            <button onClick={submitDisable} style={{ ...btnStyle, background: "var(--error)" }}>Disable two-factor authentication</button>
          </div>
        ) : enrollment ? (
          <div>
            <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 10 }}>Scan this QR code with your authenticator app, then enter the 6-digit code it shows.</p>
            <img src={enrollment.qr_code_data_url} alt="MFA QR code" width={180} height={180} style={{ marginBottom: 10, border: "1px solid var(--border)", borderRadius: 8 }} />
            <p style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 10 }}>Can&rsquo;t scan? Enter this secret manually: <span style={{ fontFamily: "monospace" }}>{enrollment.secret}</span></p>
            <input value={verifyCode} onChange={(e) => setVerifyCode(e.target.value)} placeholder="123456" style={inputStyle} />
            <button onClick={submitVerify} style={btnStyle}>Verify and activate</button>
          </div>
        ) : (
          <div>
            <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 10 }}>Not enabled. Adding a second factor means a stolen password alone can&rsquo;t sign in as you.</p>
            <button onClick={startEnroll} style={btnStyle}>Set up two-factor authentication</button>
          </div>
        )}
      </Section>

      <Section title="Active sessions">
        <button onClick={revokeOthers} style={{ ...ghostBtnStyle, marginBottom: 10 }}>Log out all other sessions</button>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <tbody>
            {sessions.map((s) => (
              <tr key={s.id} style={{ borderTop: "1px solid var(--border)" }}>
                <td style={{ padding: 8, fontSize: 13 }}>
                  {s.ip_address ?? "unknown IP"} <span style={{ color: "var(--text-muted)", fontSize: 11 }}>{s.user_agent ?? ""}</span>
                  {s.is_current && <span style={{ color: "var(--gold-bright)", fontSize: 11, fontWeight: 600 }}> (this session)</span>}
                  <div style={{ color: "var(--text-muted)", fontSize: 11 }}>Signed in {new Date(s.created_at).toLocaleString()}</div>
                </td>
                <td style={{ padding: 8, textAlign: "right" }}>
                  {!s.is_current && <button onClick={() => revoke(s.id)} style={ghostBtnStyle}>Revoke</button>}
                </td>
              </tr>
            ))}
            {sessions.length === 0 && (
              <tr><td style={{ padding: 8, fontSize: 13, color: "var(--text-muted)" }}>No active sessions.</td></tr>
            )}
          </tbody>
        </table>
      </Section>
    </div>
  );
}
