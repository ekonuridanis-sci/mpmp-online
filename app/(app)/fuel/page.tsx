"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const PROPERTY_TYPES = ["NCV", "GCV", "DENSITY", "CARBON_CONTENT"];

export default function FuelPage() {
  const [fuelTypes, setFuelTypes] = useState<any[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [properties, setProperties] = useState<Record<string, any[]>>({});
  const [propForm, setPropForm] = useState<Record<string, { propertyType: string; value: string; unit: string; source: string }>>({});
  const [error, setError] = useState<string | null>(null);

  function load() {
    api
      .listFuelTypes()
      .then(async (types) => {
        setFuelTypes(types);
        const entries = await Promise.all(types.map(async (t: any) => [t.id, await api.listFuelProperties(t.id)] as const));
        setProperties(Object.fromEntries(entries));
      })
      .catch((e) => setError(e.message));
  }

  useEffect(load, []);

  async function createFuelType() {
    setError(null);
    try {
      await api.createFuelType({ code, name });
      setCode("");
      setName("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  function formFor(id: string) {
    return propForm[id] ?? { propertyType: "NCV", value: "", unit: "MJ/kg", source: "" };
  }

  function updateForm(id: string, patch: Partial<{ propertyType: string; value: string; unit: string; source: string }>) {
    setPropForm((m) => ({ ...m, [id]: { ...formFor(id), ...patch } }));
  }

  async function addProperty(fuelTypeId: string) {
    const f = formFor(fuelTypeId);
    if (!f.value || !f.source) return;
    setError(null);
    try {
      await api.createFuelProperty(fuelTypeId, {
        property_type: f.propertyType,
        value: Number(f.value),
        unit: f.unit,
        source: f.source,
        effective_date: new Date().toISOString().slice(0, 10),
      });
      setPropForm((m) => ({ ...m, [fuelTypeId]: { propertyType: "NCV", value: "", unit: "MJ/kg", source: "" } }));
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 20 }}>Fuel Catalogue</h1>
      <p style={{ color: "#64748b", fontSize: 13, marginBottom: 20, maxWidth: 640 }}>
        No heating value ships baked into the platform -- every NCV/GCV/density figure below must be entered with its own source and effective date.
      </p>

      <div style={{ background: "#fff", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px rgba(0,0,0,0.1)", marginBottom: 24 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New fuel type</h2>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Code</label>
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. COAL"
              style={{ padding: 8, border: "1px solid #cbd5e1", borderRadius: 6, width: 160 }} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)}
              style={{ padding: 8, border: "1px solid #cbd5e1", borderRadius: 6, width: 260 }} />
          </div>
          <button onClick={createFuelType} style={{ padding: "8px 14px", background: "#2563eb", color: "#fff", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Add fuel type
          </button>
        </div>
        {error && <div style={{ color: "#dc2626", marginTop: 8, fontSize: 13 }}>{error}</div>}
      </div>

      {fuelTypes.map((t) => (
        <div key={t.id} style={{ background: "#fff", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px rgba(0,0,0,0.1)", marginBottom: 16 }}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>
            {t.name} <span style={{ color: "#94a3b8", fontWeight: 400, fontSize: 13 }}>({t.code})</span>
          </div>

          <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 10 }}>
            <thead>
              <tr style={{ background: "#f1f5f9", textAlign: "left" }}>
                <th style={{ padding: 8, fontSize: 12 }}>Property</th>
                <th style={{ padding: 8, fontSize: 12 }}>Value</th>
                <th style={{ padding: 8, fontSize: 12 }}>Unit</th>
                <th style={{ padding: 8, fontSize: 12 }}>Source</th>
                <th style={{ padding: 8, fontSize: 12 }}>Effective date</th>
              </tr>
            </thead>
            <tbody>
              {(properties[t.id] ?? []).map((p) => (
                <tr key={p.id} style={{ borderTop: "1px solid #e2e8f0" }}>
                  <td style={{ padding: 8, fontSize: 13 }}>{p.property_type}</td>
                  <td style={{ padding: 8, fontSize: 13, fontFamily: "monospace" }}>{p.value}</td>
                  <td style={{ padding: 8, fontSize: 13 }}>{p.unit}</td>
                  <td style={{ padding: 8, fontSize: 13 }}>{p.source}</td>
                  <td style={{ padding: 8, fontSize: 13 }}>{p.effective_date}</td>
                </tr>
              ))}
              {(properties[t.id] ?? []).length === 0 && (
                <tr><td colSpan={5} style={{ padding: 8, fontSize: 13, color: "#94a3b8" }}>No properties entered yet.</td></tr>
              )}
            </tbody>
          </table>

          <div style={{ display: "flex", gap: 6, marginTop: 10, alignItems: "flex-end" }}>
            <select value={formFor(t.id).propertyType} onChange={(e) => updateForm(t.id, { propertyType: e.target.value })}
              style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6, fontSize: 13 }}>
              {PROPERTY_TYPES.map((p) => (<option key={p} value={p}>{p}</option>))}
            </select>
            <input type="number" step="any" placeholder="Value" value={formFor(t.id).value} onChange={(e) => updateForm(t.id, { value: e.target.value })}
              style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6, fontSize: 13, width: 90 }} />
            <input placeholder="Unit" value={formFor(t.id).unit} onChange={(e) => updateForm(t.id, { unit: e.target.value })}
              style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6, fontSize: 13, width: 90 }} />
            <input placeholder="Source (required)" value={formFor(t.id).source} onChange={(e) => updateForm(t.id, { source: e.target.value })}
              style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6, fontSize: 13, width: 180 }} />
            <button onClick={() => addProperty(t.id)} style={{ background: "#0f172a", color: "#fff", border: "none", borderRadius: 4, padding: "6px 10px", cursor: "pointer", fontSize: 12 }}>
              Add property
            </button>
          </div>
        </div>
      ))}
      {fuelTypes.length === 0 && <p style={{ color: "#94a3b8", fontSize: 13 }}>No fuel types yet.</p>}
    </div>
  );
}
