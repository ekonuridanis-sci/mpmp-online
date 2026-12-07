"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, setToken } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("orgadmin@mpmp.io");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // MFA challenge step (batch 15): /auth/login returns {mfa_required:
  // true, challenge_token} instead of a token when the account has ACTIVE
  // MFA. The UI switches to a code-entry step and calls
  // /auth/mfa/challenge with it, instead of completing login directly.
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.login(email, password);
      if ("mfa_required" in res) {
        setChallengeToken(res.challenge_token);
      } else {
        setToken(res.access_token);
        router.push("/dashboard");
      }
    } catch (err: any) {
      setError(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  }

  async function onSubmitMfa(e: React.FormEvent) {
    e.preventDefault();
    if (!challengeToken) return;
    setError(null);
    setLoading(true);
    try {
      const res = await api.mfaChallenge(challengeToken, mfaCode);
      setToken(res.access_token);
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "Verification failed");
    } finally {
      setLoading(false);
    }
  }

  if (challengeToken) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg)" }}>
        <form
          onSubmit={onSubmitMfa}
          style={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
            padding: 32,
            borderRadius: 12,
            width: 360,
            boxShadow: "0 10px 30px var(--shadow)",
          }}
        >
          <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 4, color: "var(--text-primary)" }}>Two-factor authentication</h1>
          <p style={{ color: "var(--text-muted)", marginBottom: 20, fontSize: 14 }}>
            Enter the 6-digit code from your authenticator app, or a recovery code.
          </p>
          <input
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value)}
            placeholder="123456 or recovery code"
            style={{ width: "100%", padding: 10, marginBottom: 14, border: "1px solid var(--border)", borderRadius: 6, background: "var(--bg-elevated)", color: "var(--text-primary)" }}
            autoFocus
            required
          />
          {error && <div style={{ color: "var(--error)", fontSize: 13, marginBottom: 10 }}>{error}</div>}
          <button
            type="submit"
            disabled={loading}
            style={{ width: "100%", padding: 10, background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}
          >
            {loading ? "Verifying..." : "Verify"}
          </button>
          <button
            type="button"
            onClick={() => { setChallengeToken(null); setMfaCode(""); setError(null); }}
            style={{ width: "100%", padding: 8, background: "none", border: "none", color: "var(--text-muted)", marginTop: 10, cursor: "pointer", fontSize: 13 }}
          >
            Back to login
          </button>
        </form>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg)" }}>
      <form
        onSubmit={onSubmit}
        style={{
          background: "var(--surface)",
          border: "1px solid var(--border)",
          padding: 32,
          borderRadius: 12,
          width: 360,
          boxShadow: "0 10px 30px var(--shadow)",
        }}
      >
        <h1 className="mpmp-logo-glow" style={{ fontSize: 22, fontWeight: 700, marginBottom: 4, color: "var(--gold-bright)", letterSpacing: 1 }}>
          MPMP
        </h1>
        <p style={{ color: "var(--text-muted)", marginBottom: 20, fontSize: 14 }}>Machine Performance Monitoring Platform</p>
        <label style={{ display: "block", fontSize: 13, marginBottom: 4, color: "var(--text-secondary)" }}>Email</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          style={{ width: "100%", padding: 10, marginBottom: 14, border: "1px solid var(--border)", borderRadius: 6, background: "var(--bg-elevated)", color: "var(--text-primary)" }}
          required
        />
        <label style={{ display: "block", fontSize: 13, marginBottom: 4, color: "var(--text-secondary)" }}>Password</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{ width: "100%", padding: 10, marginBottom: 14, border: "1px solid var(--border)", borderRadius: 6, background: "var(--bg-elevated)", color: "var(--text-primary)" }}
          required
        />
        {error && <div style={{ color: "var(--error)", fontSize: 13, marginBottom: 10 }}>{error}</div>}
        <button
          type="submit"
          disabled={loading}
          style={{ width: "100%", padding: 10, background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}
        >
          {loading ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </div>
  );
}
