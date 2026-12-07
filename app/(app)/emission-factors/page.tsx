"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const inputStyle = { padding: 6, border: "1px solid var(--border)", borderRadius: 6, fontSize: 13 } as const;
const btnStyle = { padding: "6px 10px", background: "var(--surface-active)", color: "var(--text-primary)", border: "none", borderRadius: 6, fontSize: 12, cursor: "pointer" } as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", marginBottom: 20 }}>
      <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>{title}</h2>
      {children}
    </div>
  );
}

// Emission Factor Administration (batch 14). This table existed since the
// platform's first migration but had no API or UI until this batch -- see
// db/migrations/20261203180000_add_fuel_energy_pricing_emission_admin.sql.
// fuel_type_code (shown read-only below) is what an operator must enter
// for the "Fuel Type" measurement parameter on a batch for this factor to
// apply -- a pre-existing, free-numeric-code design this batch does not
// change. GWP Factors below are the real IPCC reference constants: a
// lookup to help fill in this form, not a live join into the calculation
// engine.
export default function EmissionFactorsPage() {
  const [factors, setFactors] = useState<any[]>([]);
  const [fuelTypes, setFuelTypes] = useState<any[]>([]);
  const [gwpFactors, setGwpFactors] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const [form, setForm] = useState({ fuel_type_id: "", co2: "", ch4: "", n2o: "", gwpCh4: "29.8", gwpN2o: "273" });

  function load() {
    api.listEmissionFactors().then(setFactors).catch((e) => setError(e.message));
    api.listFuelTypes().then(setFuelTypes).catch((e) => setError(e.message));
    api.listGwpFactors().then(setGwpFactors).catch((e) => setError(e.message));
  }
  useEffect(load, []);

  const linkedFuelTypeIds = new Set(factors.map((f) => f.fuel_type_id).filter(Boolean));
  const availableFuelTypes = fuelTypes.filter((t) => !linkedFuelTypeIds.has(t.id));

  async function createFactor() {
    if (!form.fuel_type_id || !form.co2 || !form.ch4 || !form.n2o || !form.gwpCh4 || !form.gwpN2o) return;
    setError(null);
    try {
      await api.createEmissionFactor({
        fuel_type_id: form.fuel_type_id,
        co2_kg_per_gj: Number(form.co2),
        ch4_kg_per_gj: Number(form.ch4),
        n2o_kg_per_gj: Number(form.n2o),
        gwp_ch4: Number(form.gwpCh4),
        gwp_n2o: Number(form.gwpN2o),
      });
      setForm({ fuel_type_id: "", co2: "", ch4: "", n2o: "", gwpCh4: "29.8", gwpN2o: "273" });
      setInfo("Emission factor created.");
      load();
    } catch (e: any) {
      setError(e.message);
      setInfo(null);
    }
  }

  async function toggleActive(id: string, isActive: boolean) {
    try {
      await api.updateEmissionFactor(id, { is_active: !isActive });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Emission Factors</h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16, maxWidth: 680 }}>
        No emission factor ships baked into a fuel type -- every CO2/CH4/N2O-per-GJ figure below is entered explicitly.
        The &ldquo;Measurement code&rdquo; column is the numeric value an operator must enter for the &ldquo;Fuel Type&rdquo;
        input when recording a measurement batch for this fuel -- a pre-existing design this page does not change.
      </p>
      {error && <div style={{ color: "var(--error)", marginBottom: 12, fontSize: 13 }}>{error}</div>}
      {info && <div style={{ color: "var(--success)", marginBottom: 12, fontSize: 13 }}>{info}</div>}

      <Section title="Configured emission factors">
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
              <th style={{ padding: 8, fontSize: 12 }}>Fuel</th>
              <th style={{ padding: 8, fontSize: 12 }}>Measurement code</th>
              <th style={{ padding: 8, fontSize: 12 }}>CO2 kg/GJ</th>
              <th style={{ padding: 8, fontSize: 12 }}>CH4 kg/GJ</th>
              <th style={{ padding: 8, fontSize: 12 }}>N2O kg/GJ</th>
              <th style={{ padding: 8, fontSize: 12 }}>GWP CH4</th>
              <th style={{ padding: 8, fontSize: 12 }}>GWP N2O</th>
              <th style={{ padding: 8, fontSize: 12 }}>Status</th>
              <th style={{ padding: 8, fontSize: 12 }}></th>
            </tr>
          </thead>
          <tbody>
            {factors.map((f) => (
              <tr key={f.id} style={{ borderTop: "1px solid var(--border)" }}>
                <td style={{ padding: 8, fontSize: 13 }}>
                  {f.fuel_name}
                  {!f.fuel_type_id && <span style={{ color: "var(--text-muted)", fontSize: 11 }}> (legacy, unlinked)</span>}
                  {f.is_demo && <span style={{ color: "var(--text-muted)", fontSize: 11 }}> (demo)</span>}
                </td>
                <td style={{ padding: 8, fontSize: 13, fontFamily: "monospace" }}>{f.fuel_type_code}</td>
                <td style={{ padding: 8, fontSize: 13, fontFamily: "monospace" }}>{f.co2_kg_per_gj}</td>
                <td style={{ padding: 8, fontSize: 13, fontFamily: "monospace" }}>{f.ch4_kg_per_gj}</td>
                <td style={{ padding: 8, fontSize: 13, fontFamily: "monospace" }}>{f.n2o_kg_per_gj}</td>
                <td style={{ padding: 8, fontSize: 13, fontFamily: "monospace" }}>{f.gwp_ch4}</td>
                <td style={{ padding: 8, fontSize: 13, fontFamily: "monospace" }}>{f.gwp_n2o}</td>
                <td style={{ padding: 8, fontSize: 13 }}>{f.is_active ? "active" : "inactive"}</td>
                <td style={{ padding: 8, fontSize: 13 }}>
                  {f.fuel_type_id && (
                    <button onClick={() => toggleActive(f.id, f.is_active)} style={{ ...btnStyle, background: "var(--surface)", color: "var(--text-primary)", border: "1px solid var(--border)" }}>
                      {f.is_active ? "Deactivate" : "Activate"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {factors.length === 0 && (
              <tr><td colSpan={9} style={{ padding: 8, fontSize: 13, color: "var(--text-muted)" }}>No emission factors configured yet.</td></tr>
            )}
          </tbody>
        </table>
      </Section>

      <Section title="Add an emission factor">
        {availableFuelTypes.length === 0 ? (
          <p style={{ color: "var(--text-muted)", fontSize: 13 }}>
            Every fuel type in the catalogue already has an emission factor, or no fuel types exist yet -- add one on the Fuel Catalogue page first.
          </p>
        ) : (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "flex-end" }}>
            <div>
              <label style={{ display: "block", fontSize: 12, marginBottom: 4 }}>Fuel type</label>
              <select value={form.fuel_type_id} onChange={(e) => setForm((f) => ({ ...f, fuel_type_id: e.target.value }))} style={{ ...inputStyle, width: 180 }}>
                <option value="">Select...</option>
                {availableFuelTypes.map((t) => (<option key={t.id} value={t.id}>{t.name}</option>))}
              </select>
            </div>
            <div>
              <label style={{ display: "block", fontSize: 12, marginBottom: 4 }}>CO2 kg/GJ</label>
              <input type="number" step="any" value={form.co2} onChange={(e) => setForm((f) => ({ ...f, co2: e.target.value }))} style={{ ...inputStyle, width: 90 }} />
            </div>
            <div>
              <label style={{ display: "block", fontSize: 12, marginBottom: 4 }}>CH4 kg/GJ</label>
              <input type="number" step="any" value={form.ch4} onChange={(e) => setForm((f) => ({ ...f, ch4: e.target.value }))} style={{ ...inputStyle, width: 90 }} />
            </div>
            <div>
              <label style={{ display: "block", fontSize: 12, marginBottom: 4 }}>N2O kg/GJ</label>
              <input type="number" step="any" value={form.n2o} onChange={(e) => setForm((f) => ({ ...f, n2o: e.target.value }))} style={{ ...inputStyle, width: 90 }} />
            </div>
            <div>
              <label style={{ display: "block", fontSize: 12, marginBottom: 4 }}>GWP CH4</label>
              <input type="number" step="any" value={form.gwpCh4} onChange={(e) => setForm((f) => ({ ...f, gwpCh4: e.target.value }))} style={{ ...inputStyle, width: 80 }} />
            </div>
            <div>
              <label style={{ display: "block", fontSize: 12, marginBottom: 4 }}>GWP N2O</label>
              <input type="number" step="any" value={form.gwpN2o} onChange={(e) => setForm((f) => ({ ...f, gwpN2o: e.target.value }))} style={{ ...inputStyle, width: 80 }} />
            </div>
            <button onClick={createFactor} style={btnStyle}>Add factor</button>
          </div>
        )}
      </Section>

      <Section title="GWP factors (IPCC reference)">
        <p style={{ color: "var(--text-muted)", fontSize: 12, marginBottom: 10 }}>
          Reference only -- used to fill in the GWP CH4/GWP N2O fields above. Not read automatically by the calculation
          engine, which stores GWP directly on each emission factor row above so a historical result never changes
          silently if this reference table is edited later.
        </p>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
              <th style={{ padding: 8, fontSize: 12 }}>Gas</th>
              <th style={{ padding: 8, fontSize: 12 }}>AR version</th>
              <th style={{ padding: 8, fontSize: 12 }}>Value</th>
              <th style={{ padding: 8, fontSize: 12 }}>Source</th>
            </tr>
          </thead>
          <tbody>
            {gwpFactors.map((g) => (
              <tr key={g.id} style={{ borderTop: "1px solid var(--border)" }}>
                <td style={{ padding: 8, fontSize: 13 }}>{g.gas}</td>
                <td style={{ padding: 8, fontSize: 13 }}>{g.gwp_version}</td>
                <td style={{ padding: 8, fontSize: 13, fontFamily: "monospace" }}>{g.value}</td>
                <td style={{ padding: 8, fontSize: 13 }}>{g.source}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
    </div>
  );
}
