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
  const [prices, setPrices] = useState<Record<string, any[]>>({});
  const [priceForm, setPriceForm] = useState<Record<string, { price: string; currency: string; unit: string; source: string }>>({});
  const [energyPrices, setEnergyPrices] = useState<any[]>([]);
  const [energyPriceForm, setEnergyPriceForm] = useState({ price: "", currency: "IDR", unit: "kWh", source: "" });
  const [error, setError] = useState<string | null>(null);

  function load() {
    api
      .listFuelTypes()
      .then(async (types) => {
        setFuelTypes(types);
        const propEntries = await Promise.all(types.map(async (t: any) => [t.id, await api.listFuelProperties(t.id)] as const));
        setProperties(Object.fromEntries(propEntries));
        const priceEntries = await Promise.all(types.map(async (t: any) => [t.id, await api.listFuelPrices(t.id)] as const));
        setPrices(Object.fromEntries(priceEntries));
      })
      .catch((e) => setError(e.message));
    api.listEnergyPrices().then(setEnergyPrices).catch((e) => setError(e.message));
  }

  useEffect(load, []);

  function priceFormFor(id: string) {
    return priceForm[id] ?? { price: "", currency: "IDR", unit: "per kg", source: "" };
  }

  function updatePriceForm(id: string, patch: Partial<{ price: string; currency: string; unit: string; source: string }>) {
    setPriceForm((m) => ({ ...m, [id]: { ...priceFormFor(id), ...patch } }));
  }

  async function addPrice(fuelTypeId: string) {
    const f = priceFormFor(fuelTypeId);
    if (!f.price || !f.source) return;
    setError(null);
    try {
      await api.createFuelPrice(fuelTypeId, {
        price: Number(f.price),
        currency: f.currency,
        unit: f.unit,
        source: f.source,
        effective_date: new Date().toISOString().slice(0, 10),
      });
      setPriceForm((m) => ({ ...m, [fuelTypeId]: { price: "", currency: f.currency, unit: f.unit, source: "" } }));
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function addEnergyPrice() {
    if (!energyPriceForm.price || !energyPriceForm.source) return;
    setError(null);
    try {
      await api.createEnergyPrice({
        price: Number(energyPriceForm.price),
        currency: energyPriceForm.currency,
        unit: energyPriceForm.unit,
        source: energyPriceForm.source,
        effective_date: new Date().toISOString().slice(0, 10),
      });
      setEnergyPriceForm({ price: "", currency: energyPriceForm.currency, unit: energyPriceForm.unit, source: "" });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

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
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 20, maxWidth: 640 }}>
        No heating value ships baked into the platform -- every NCV/GCV/density figure below must be entered with its own source and effective date.
      </p>

      <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", marginBottom: 24 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Electricity price (energy price)</h2>
        <p style={{ color: "var(--text-muted)", fontSize: 12, marginBottom: 10 }}>
          Organization-wide tariff, versioned by effective date -- same discipline as fuel heating values: no default ships baked in.
        </p>
        {energyPrices.length > 0 && (
          <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 10 }}>
            <tbody>
              {energyPrices.map((p) => (
                <tr key={p.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: 8, fontSize: 13, fontFamily: "monospace" }}>{p.price} {p.currency} / {p.unit}</td>
                  <td style={{ padding: 8, fontSize: 13 }}>{p.source}</td>
                  <td style={{ padding: 8, fontSize: 13 }}>{p.effective_date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div style={{ display: "flex", gap: 6, alignItems: "flex-end" }}>
          <input type="number" step="any" placeholder="Price" value={energyPriceForm.price} onChange={(e) => setEnergyPriceForm((f) => ({ ...f, price: e.target.value }))}
            style={{ padding: 6, border: "1px solid var(--border)", borderRadius: 6, fontSize: 13, width: 100 }} />
          <input placeholder="Currency" value={energyPriceForm.currency} onChange={(e) => setEnergyPriceForm((f) => ({ ...f, currency: e.target.value }))}
            style={{ padding: 6, border: "1px solid var(--border)", borderRadius: 6, fontSize: 13, width: 80 }} />
          <input placeholder="Unit" value={energyPriceForm.unit} onChange={(e) => setEnergyPriceForm((f) => ({ ...f, unit: e.target.value }))}
            style={{ padding: 6, border: "1px solid var(--border)", borderRadius: 6, fontSize: 13, width: 80 }} />
          <input placeholder="Source (required)" value={energyPriceForm.source} onChange={(e) => setEnergyPriceForm((f) => ({ ...f, source: e.target.value }))}
            style={{ padding: 6, border: "1px solid var(--border)", borderRadius: 6, fontSize: 13, width: 180 }} />
          <button onClick={addEnergyPrice} style={{ background: "var(--bg-elevated)", color: "var(--text-primary)", border: "none", borderRadius: 4, padding: "6px 10px", cursor: "pointer", fontSize: 12 }}>
            Add price
          </button>
        </div>
        {error && <div style={{ color: "var(--error)", marginTop: 8, fontSize: 13 }}>{error}</div>}
      </div>

      <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", marginBottom: 24 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New fuel type</h2>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Code</label>
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. COAL"
              style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6, width: 160 }} />
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)}
              style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6, width: 260 }} />
          </div>
          <button onClick={createFuelType} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Add fuel type
          </button>
        </div>
        {error && <div style={{ color: "var(--error)", marginTop: 8, fontSize: 13 }}>{error}</div>}
      </div>

      {fuelTypes.map((t) => (
        <div key={t.id} style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", marginBottom: 16 }}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>
            {t.name} <span style={{ color: "var(--text-muted)", fontWeight: 400, fontSize: 13 }}>({t.code})</span>
          </div>

          <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 10 }}>
            <thead>
              <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
                <th style={{ padding: 8, fontSize: 12 }}>Property</th>
                <th style={{ padding: 8, fontSize: 12 }}>Value</th>
                <th style={{ padding: 8, fontSize: 12 }}>Unit</th>
                <th style={{ padding: 8, fontSize: 12 }}>Source</th>
                <th style={{ padding: 8, fontSize: 12 }}>Effective date</th>
              </tr>
            </thead>
            <tbody>
              {(properties[t.id] ?? []).map((p) => (
                <tr key={p.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: 8, fontSize: 13 }}>{p.property_type}</td>
                  <td style={{ padding: 8, fontSize: 13, fontFamily: "monospace" }}>{p.value}</td>
                  <td style={{ padding: 8, fontSize: 13 }}>{p.unit}</td>
                  <td style={{ padding: 8, fontSize: 13 }}>{p.source}</td>
                  <td style={{ padding: 8, fontSize: 13 }}>{p.effective_date}</td>
                </tr>
              ))}
              {(properties[t.id] ?? []).length === 0 && (
                <tr><td colSpan={5} style={{ padding: 8, fontSize: 13, color: "var(--text-muted)" }}>No properties entered yet.</td></tr>
              )}
            </tbody>
          </table>

          <div style={{ display: "flex", gap: 6, marginTop: 10, alignItems: "flex-end" }}>
            <select value={formFor(t.id).propertyType} onChange={(e) => updateForm(t.id, { propertyType: e.target.value })}
              style={{ padding: 6, border: "1px solid var(--border)", borderRadius: 6, fontSize: 13 }}>
              {PROPERTY_TYPES.map((p) => (<option key={p} value={p}>{p}</option>))}
            </select>
            <input type="number" step="any" placeholder="Value" value={formFor(t.id).value} onChange={(e) => updateForm(t.id, { value: e.target.value })}
              style={{ padding: 6, border: "1px solid var(--border)", borderRadius: 6, fontSize: 13, width: 90 }} />
            <input placeholder="Unit" value={formFor(t.id).unit} onChange={(e) => updateForm(t.id, { unit: e.target.value })}
              style={{ padding: 6, border: "1px solid var(--border)", borderRadius: 6, fontSize: 13, width: 90 }} />
            <input placeholder="Source (required)" value={formFor(t.id).source} onChange={(e) => updateForm(t.id, { source: e.target.value })}
              style={{ padding: 6, border: "1px solid var(--border)", borderRadius: 6, fontSize: 13, width: 180 }} />
            <button onClick={() => addProperty(t.id)} style={{ background: "var(--bg-elevated)", color: "var(--text-primary)", border: "none", borderRadius: 4, padding: "6px 10px", cursor: "pointer", fontSize: 12 }}>
              Add property
            </button>
          </div>

          <div style={{ fontSize: 13, fontWeight: 600, marginTop: 16, marginBottom: 6, color: "var(--text-secondary)" }}>Prices</div>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <tbody>
              {(prices[t.id] ?? []).map((p) => (
                <tr key={p.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: 8, fontSize: 13, fontFamily: "monospace" }}>{p.price} {p.currency} / {p.unit}</td>
                  <td style={{ padding: 8, fontSize: 13 }}>{p.source}</td>
                  <td style={{ padding: 8, fontSize: 13 }}>{p.effective_date}</td>
                </tr>
              ))}
              {(prices[t.id] ?? []).length === 0 && (
                <tr><td colSpan={3} style={{ padding: 8, fontSize: 13, color: "var(--text-muted)" }}>No prices entered yet.</td></tr>
              )}
            </tbody>
          </table>
          <div style={{ display: "flex", gap: 6, marginTop: 10, alignItems: "flex-end" }}>
            <input type="number" step="any" placeholder="Price" value={priceFormFor(t.id).price} onChange={(e) => updatePriceForm(t.id, { price: e.target.value })}
              style={{ padding: 6, border: "1px solid var(--border)", borderRadius: 6, fontSize: 13, width: 90 }} />
            <input placeholder="Currency" value={priceFormFor(t.id).currency} onChange={(e) => updatePriceForm(t.id, { currency: e.target.value })}
              style={{ padding: 6, border: "1px solid var(--border)", borderRadius: 6, fontSize: 13, width: 70 }} />
            <input placeholder="Unit" value={priceFormFor(t.id).unit} onChange={(e) => updatePriceForm(t.id, { unit: e.target.value })}
              style={{ padding: 6, border: "1px solid var(--border)", borderRadius: 6, fontSize: 13, width: 90 }} />
            <input placeholder="Source (required)" value={priceFormFor(t.id).source} onChange={(e) => updatePriceForm(t.id, { source: e.target.value })}
              style={{ padding: 6, border: "1px solid var(--border)", borderRadius: 6, fontSize: 13, width: 180 }} />
            <button onClick={() => addPrice(t.id)} style={{ background: "var(--bg-elevated)", color: "var(--text-primary)", border: "none", borderRadius: 4, padding: "6px 10px", cursor: "pointer", fontSize: 12 }}>
              Add price
            </button>
          </div>
        </div>
      ))}
      {fuelTypes.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No fuel types yet.</p>}
    </div>
  );
}
