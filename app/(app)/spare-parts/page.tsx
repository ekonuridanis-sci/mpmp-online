"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function SparePartsPage() {
  const [parts, setParts] = useState<any[]>([]);
  const [partNumber, setPartNumber] = useState("");
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("each");
  const [minStock, setMinStock] = useState("0");
  const [currentStock, setCurrentStock] = useState("0");
  const [error, setError] = useState<string | null>(null);

  function load() {
    api.listSpareParts().then(setParts).catch((e) => setError(e.message));
  }

  useEffect(load, []);

  async function createPart() {
    setError(null);
    try {
      await api.createSparePart({ part_number: partNumber, name, unit, min_stock: Number(minStock), current_stock: Number(currentStock) });
      setPartNumber("");
      setName("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 20 }}>Spare Parts</h1>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 24 }}>
        <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New spare part</h2>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Part number</label>
          <input value={partNumber} onChange={(e) => setPartNumber(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Unit</label>
          <input value={unit} onChange={(e) => setUnit(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <div style={{ display: "flex", gap: 8 }}>
            <div>
              <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Min stock</label>
              <input type="number" value={minStock} onChange={(e) => setMinStock(e.target.value)}
                style={{ padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6, width: 100 }} />
            </div>
            <div>
              <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Current stock</label>
              <input type="number" value={currentStock} onChange={(e) => setCurrentStock(e.target.value)}
                style={{ padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6, width: 100 }} />
            </div>
          </div>
          <button onClick={createPart} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Create spare part
          </button>
          {error && <div style={{ color: "var(--error)", marginTop: 8, fontSize: 13 }}>{error}</div>}
        </div>

        <div style={{ background: "var(--surface)", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px var(--shadow)", height: "fit-content" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
                <th style={{ padding: 12, fontSize: 13 }}>Part #</th>
                <th style={{ padding: 12, fontSize: 13 }}>Name</th>
                <th style={{ padding: 12, fontSize: 13 }}>Stock</th>
                <th style={{ padding: 12, fontSize: 13 }}>Reorder point</th>
              </tr>
            </thead>
            <tbody>
              {parts.map((p) => (
                <tr key={p.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: 12, fontFamily: "monospace", fontSize: 13 }}>{p.part_number}</td>
                  <td style={{ padding: 12, fontWeight: 600 }}>{p.name}</td>
                  <td style={{ padding: 12 }}>
                    <span style={{ color: p.current_stock <= p.reorder_point ? "var(--error)" : "inherit", fontWeight: p.current_stock <= p.reorder_point ? 700 : 400 }}>
                      {p.current_stock} {p.unit}
                    </span>
                  </td>
                  <td style={{ padding: 12, fontSize: 13, color: "var(--text-muted)" }}>{p.reorder_point} {p.unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {parts.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13, padding: 12 }}>No spare parts yet.</p>}
        </div>
      </div>
    </div>
  );
}
