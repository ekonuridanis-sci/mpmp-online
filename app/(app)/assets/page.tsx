"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

const ASSET_TYPES = ["SYSTEM", "EQUIPMENT", "COMPONENT", "INSTRUMENT", "SENSOR", "FACILITY", "OTHER"];
const ASSET_STATUSES = ["PLANNED", "PROCUREMENT", "INSTALLED", "COMMISSIONED", "OPERATING", "STANDBY", "MAINTENANCE", "DECOMMISSIONED", "RETIRED", "DISPOSED", "UNKNOWN"];
const CRITICALITY_LEVELS = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

export default function AssetsPage() {
  const [assets, setAssets] = useState<any[]>([]);
  const [machines, setMachines] = useState<any[]>([]);
  const [assetCode, setAssetCode] = useState("");
  const [assetName, setAssetName] = useState("");
  const [assetType, setAssetType] = useState("EQUIPMENT");
  const [parentAssetId, setParentAssetId] = useState("");
  const [machineId, setMachineId] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [model, setModel] = useState("");
  const [status, setStatus] = useState("OPERATING");
  const [criticality, setCriticality] = useState("");
  const [error, setError] = useState<string | null>(null);

  function load() {
    api.listAssets().then(setAssets).catch((e) => setError(e.message));
  }

  useEffect(() => {
    api.listMachines().then(setMachines);
    load();
  }, []);

  const assetLabel = (id: string | null) => {
    if (!id) return "--";
    const a = assets.find((a) => a.id === id);
    return a ? a.asset_name : id.slice(0, 8);
  };
  const machineLabel = (id: string | null) => {
    if (!id) return "--";
    const m = machines.find((m) => m.id === id);
    return m ? `${m.code} -- ${m.name}` : id.slice(0, 8);
  };

  async function createAsset() {
    setError(null);
    try {
      await api.createAsset({
        asset_code: assetCode, asset_name: assetName, asset_type: assetType,
        parent_asset_id: parentAssetId || undefined, machine_id: machineId || undefined,
        manufacturer: manufacturer || undefined, model: model || undefined,
        status, criticality: criticality || undefined,
      });
      setAssetCode(""); setAssetName(""); setManufacturer(""); setModel("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Assets</h1>
      <p style={{ color: "#64748b", fontSize: 13, marginBottom: 16 }}>
        Basic asset register: code, hierarchy, and an optional link to a monitored machine. Specifications,
        documents, warranties and costs live on each asset&apos;s detail page. This is a trimmed-down port of the
        original&apos;s much larger asset-management subsystem (criticality scoring, BOM, calibration, bulk import
        are not included here).
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 24 }}>
        <div style={{ background: "#fff", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px rgba(0,0,0,0.1)" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New asset</h2>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Asset code</label>
          <input value={assetCode} onChange={(e) => setAssetCode(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Name</label>
          <input value={assetName} onChange={(e) => setAssetName(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Type</label>
          <select value={assetType} onChange={(e) => setAssetType(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }}>
            {ASSET_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Parent asset (optional)</label>
          <select value={parentAssetId} onChange={(e) => setParentAssetId(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }}>
            <option value="">-- none --</option>
            {assets.map((a) => (<option key={a.id} value={a.id}>{a.asset_code} -- {a.asset_name}</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Linked machine (optional)</label>
          <select value={machineId} onChange={(e) => setMachineId(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }}>
            <option value="">-- none --</option>
            {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
          </select>
          <div style={{ display: "flex", gap: 8 }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Manufacturer</label>
              <input value={manufacturer} onChange={(e) => setManufacturer(e.target.value)}
                style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }} />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Model</label>
              <input value={model} onChange={(e) => setModel(e.target.value)}
                style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value)}
                style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }}>
                {ASSET_STATUSES.map((s) => (<option key={s} value={s}>{s}</option>))}
              </select>
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Criticality</label>
              <select value={criticality} onChange={(e) => setCriticality(e.target.value)}
                style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid #cbd5e1", borderRadius: 6 }}>
                <option value="">-- unset --</option>
                {CRITICALITY_LEVELS.map((c) => (<option key={c} value={c}>{c}</option>))}
              </select>
            </div>
          </div>
          <button onClick={createAsset} style={{ padding: "8px 14px", background: "#2563eb", color: "#fff", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Create asset
          </button>
          {error && <div style={{ color: "#dc2626", marginTop: 8, fontSize: 13 }}>{error}</div>}
        </div>

        <div style={{ background: "#fff", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,0.1)", height: "fit-content" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "#f1f5f9", textAlign: "left" }}>
                <th style={{ padding: 12, fontSize: 13 }}>Code / Name</th>
                <th style={{ padding: 12, fontSize: 13 }}>Type</th>
                <th style={{ padding: 12, fontSize: 13 }}>Parent</th>
                <th style={{ padding: 12, fontSize: 13 }}>Linked machine</th>
                <th style={{ padding: 12, fontSize: 13 }}>Status / Criticality</th>
              </tr>
            </thead>
            <tbody>
              {assets.map((a) => (
                <tr key={a.id} style={{ borderTop: "1px solid #e2e8f0" }}>
                  <td style={{ padding: 12 }}>
                    <Link href={`/assets/${a.id}`} style={{ fontWeight: 600, color: "#2563eb", textDecoration: "none" }}>{a.asset_name}</Link>
                    <div style={{ fontFamily: "monospace", fontSize: 12, color: "#94a3b8" }}>{a.asset_code}</div>
                  </td>
                  <td style={{ padding: 12, fontSize: 13, color: "#64748b" }}>{a.asset_type}</td>
                  <td style={{ padding: 12, fontSize: 13, color: "#64748b" }}>{assetLabel(a.parent_asset_id)}</td>
                  <td style={{ padding: 12, fontSize: 13, color: "#64748b" }}>{machineLabel(a.machine_id)}</td>
                  <td style={{ padding: 12, fontSize: 13 }}>
                    {a.status}{a.criticality ? ` / ${a.criticality}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {assets.length === 0 && <p style={{ color: "#94a3b8", fontSize: 13, padding: 12 }}>No assets yet.</p>}
        </div>
      </div>
    </div>
  );
}
