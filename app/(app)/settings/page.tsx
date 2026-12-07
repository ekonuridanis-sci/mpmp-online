"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const COMMON_SCOPES = [
  "machine.read", "measurement.read", "measurement.write", "alert.read",
  "maintenance.read", "maintenance.write", "user.read", "organization.read", "settings.read",
];

export default function SettingsPage() {
  // System settings
  const [settings, setSettings] = useState<any[]>([]);
  const [newKey, setNewKey] = useState("");
  const [newValue, setNewValue] = useState("");
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // API clients & keys
  const [clients, setClients] = useState<any[]>([]);
  const [clientName, setClientName] = useState("");
  const [clientDescription, setClientDescription] = useState("");
  const [keysByClient, setKeysByClient] = useState<Record<string, any[]>>({});
  const [scopesByClient, setScopesByClient] = useState<Record<string, string[]>>({});
  const [revealedKeys, setRevealedKeys] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);

  function loadSettings() {
    api.listSettings().then(setSettings).catch((e) => setSettingsError(e.message));
  }

  function loadClients() {
    api
      .listApiClients()
      .then(async (cs) => {
        setClients(cs);
        const entries = await Promise.all(cs.map(async (c: any) => [c.id, await api.listApiKeys(c.id)] as const));
        setKeysByClient(Object.fromEntries(entries));
      })
      .catch((e) => setApiError(e.message));
  }

  useEffect(() => {
    loadSettings();
    loadClients();
  }, []);

  async function saveSetting(key: string, value: string) {
    setSettingsError(null);
    try {
      await api.updateSetting(key, value);
      loadSettings();
    } catch (e: any) {
      setSettingsError(e.message);
    }
  }

  async function addSetting() {
    if (!newKey) return;
    await saveSetting(newKey, newValue);
    setNewKey("");
    setNewValue("");
  }

  async function createClient() {
    setApiError(null);
    try {
      await api.createApiClient({ name: clientName, description: clientDescription || undefined });
      setClientName("");
      setClientDescription("");
      loadClients();
    } catch (e: any) {
      setApiError(e.message);
    }
  }

  function toggleScope(clientId: string, scope: string) {
    setScopesByClient((m) => {
      const current = m[clientId] ?? [];
      return { ...m, [clientId]: current.includes(scope) ? current.filter((s) => s !== scope) : [...current, scope] };
    });
  }

  async function createKey(clientId: string) {
    setApiError(null);
    try {
      const scopes = scopesByClient[clientId] ?? [];
      const created = await api.createApiKey({ api_client_id: clientId, scopes });
      setRevealedKeys((m) => ({ ...m, [created.id]: created.api_key }));
      loadClients();
    } catch (e: any) {
      setApiError(e.message);
    }
  }

  async function revoke(id: string) {
    await api.revokeApiKey(id);
    loadClients();
  }

  async function rotate(id: string) {
    const created = await api.rotateApiKey(id);
    setRevealedKeys((m) => ({ ...m, [created.id]: created.api_key }));
    loadClients();
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 20 }}>Settings &amp; API</h1>

      <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", marginBottom: 24 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>System settings</h2>
        {settings.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 12 }}>No settings have been created yet.</p>}
        {settings.map((s) => (
          <SettingRow key={s.id} setting={s} onSave={saveSetting} />
        ))}
        <div style={{ display: "flex", gap: 8, marginTop: 16, alignItems: "flex-end" }}>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>New key</label>
            <input value={newKey} onChange={(e) => setNewKey(e.target.value)} placeholder="e.g. notifications.email_enabled"
              style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6, width: 260 }} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Value</label>
            <input value={newValue} onChange={(e) => setNewValue(e.target.value)}
              style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6, width: 200 }} />
          </div>
          <button onClick={addSetting} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Add
          </button>
        </div>
        {settingsError && <div style={{ color: "var(--error)", marginTop: 8, fontSize: 13 }}>{settingsError}</div>}
      </div>

      <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>API clients &amp; keys</h2>
        <div style={{ display: "flex", gap: 8, marginBottom: 20, alignItems: "flex-end" }}>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Client name</label>
            <input value={clientName} onChange={(e) => setClientName(e.target.value)}
              style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6, width: 220 }} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Description</label>
            <input value={clientDescription} onChange={(e) => setClientDescription(e.target.value)}
              style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6, width: 280 }} />
          </div>
          <button onClick={createClient} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Create client
          </button>
        </div>
        {apiError && <div style={{ color: "var(--error)", marginBottom: 12, fontSize: 13 }}>{apiError}</div>}

        {clients.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No API clients yet.</p>}
        {clients.map((c) => (
          <div key={c.id} style={{ borderTop: "1px solid var(--border)", paddingTop: 16, marginTop: 16 }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>{c.name}</div>
            {c.description && <div style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 8 }}>{c.description}</div>}

            {(keysByClient[c.id] ?? []).map((k) => (
              <div key={k.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, padding: "6px 0" }}>
                <div>
                  <span style={{ fontFamily: "monospace" }}>{k.key_prefix}...</span>{" "}
                  <span style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, marginLeft: 6, background: k.status === "ACTIVE" ? "var(--success-bg)" : k.status === "EXPIRED" ? "var(--warning-bg)" : "var(--error-bg)", color: k.status === "ACTIVE" ? "var(--success)" : k.status === "EXPIRED" ? "var(--warning)" : "var(--error)" }}>
                    {k.status}
                  </span>
                  <span style={{ color: "var(--text-muted)", marginLeft: 8 }}>{(k.scopes ?? []).join(", ")}</span>
                  {revealedKeys[k.id] && (
                    <div style={{ marginTop: 4, fontFamily: "monospace", fontSize: 12, background: "var(--surface-hover)", padding: 6, borderRadius: 4 }}>
                      {revealedKeys[k.id]} <span style={{ color: "var(--error)" }}>(shown once — copy it now)</span>
                    </div>
                  )}
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  {k.status === "ACTIVE" && (
                    <>
                      <button onClick={() => rotate(k.id)} style={{ background: "none", border: "1px solid var(--border)", borderRadius: 4, padding: "3px 8px", cursor: "pointer", fontSize: 12 }}>
                        Rotate
                      </button>
                      <button onClick={() => revoke(k.id)} style={{ background: "none", border: "1px solid var(--error)", color: "var(--error)", borderRadius: 4, padding: "3px 8px", cursor: "pointer", fontSize: 12 }}>
                        Revoke
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}

            <div style={{ marginTop: 10 }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
                {COMMON_SCOPES.map((scope) => (
                  <label key={scope} style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 4, border: "1px solid var(--border)", borderRadius: 6, padding: "3px 6px" }}>
                    <input type="checkbox" checked={(scopesByClient[c.id] ?? []).includes(scope)} onChange={() => toggleScope(c.id, scope)} />
                    {scope}
                  </label>
                ))}
              </div>
              <button onClick={() => createKey(c.id)} style={{ background: "var(--bg-elevated)", color: "var(--text-primary)", border: "none", borderRadius: 4, padding: "5px 10px", cursor: "pointer", fontSize: 12 }}>
                Generate new key
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SettingRow({ setting, onSave }: { setting: any; onSave: (key: string, value: string) => void }) {
  const [value, setValue] = useState(setting.value);
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center", padding: "6px 0", borderBottom: "1px solid var(--border)" }}>
      <div style={{ width: 260, fontFamily: "monospace", fontSize: 13 }}>{setting.key}</div>
      <input value={value} onChange={(e) => setValue(e.target.value)}
        style={{ flex: 1, padding: 6, border: "1px solid var(--border)", borderRadius: 6, fontSize: 13 }} />
      <button onClick={() => onSave(setting.key, value)} style={{ background: "none", border: "1px solid var(--border)", borderRadius: 4, padding: "3px 8px", cursor: "pointer", fontSize: 12 }}>
        Save
      </button>
    </div>
  );
}
