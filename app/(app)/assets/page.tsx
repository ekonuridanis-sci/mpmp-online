"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

const ASSET_TYPES = ["SYSTEM", "EQUIPMENT", "COMPONENT", "INSTRUMENT", "SENSOR", "FACILITY", "OTHER"];
const ASSET_STATUSES = ["PLANNED", "PROCUREMENT", "INSTALLED", "COMMISSIONED", "OPERATING", "STANDBY", "MAINTENANCE", "DECOMMISSIONED", "RETIRED", "DISPOSED", "UNKNOWN"];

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
        status,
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
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 16 }}>
        Basic asset register: code, hierarchy, and an optional link to a monitored machine. Specifications,
        documents, warranties, costs, relationships, criticality, identifiers, service contracts, calibration,
        spare parts, lifecycle events and decommissioning all live on each asset&apos;s detail page. Criticality is
        never set here directly -- open an asset and record a criticality assessment instead. Bulk CSV import and
        QR/barcode image generation are not included in this port.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 24 }}>
        <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>New asset</h2>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Asset code</label>
          <input value={assetCode} onChange={(e) => setAssetCode(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Name</label>
          <input value={assetName} onChange={(e) => setAssetName(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Type</label>
          <select value={assetType} onChange={(e) => setAssetType(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {ASSET_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Parent asset (optional)</label>
          <select value={parentAssetId} onChange={(e) => setParentAssetId(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            <option value="">-- none --</option>
            {assets.map((a) => (<option key={a.id} value={a.id}>{a.asset_code} -- {a.asset_name}</option>))}
          </select>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Linked machine (optional)</label>
          <select value={machineId} onChange={(e) => setMachineId(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            <option value="">-- none --</option>
            {machines.map((m) => (<option key={m.id} value={m.id}>{m.code} -- {m.name}</option>))}
          </select>
          <div style={{ display: "flex", gap: 8 }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Manufacturer</label>
              <input value={manufacturer} onChange={(e) => setManufacturer(e.target.value)}
                style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Model</label>
              <input value={model} onChange={(e) => setModel(e.target.value)}
                style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }} />
            </div>
          </div>
          <label style={{ display: "block", fontSize: 13, marginBottom: 4 }}>Status</label>
          <select value={status} onChange={(e) => setStatus(e.target.value)}
            style={{ width: "100%", padding: 8, marginBottom: 10, border: "1px solid var(--border)", borderRadius: 6 }}>
            {ASSET_STATUSES.map((s) => (<option key={s} value={s}>{s}</option>))}
          </select>
          <button onClick={createAsset} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
            Create asset
          </button>
          {error && <div style={{ color: "var(--error)", marginTop: 8, fontSize: 13 }}>{error}</div>}
        </div>

        <div style={{ background: "var(--surface)", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px var(--shadow)", height: "fit-content" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
                <th style={{ padding: 12, fontSize: 13 }}>Code / Name</th>
                <th style={{ padding: 12, fontSize: 13 }}>Type</th>
                <th style={{ padding: 12, fontSize: 13 }}>Parent</th>
                <th style={{ padding: 12, fontSize: 13 }}>Linked machine</th>
                <th style={{ padding: 12, fontSize: 13 }}>Status / Criticality</th>
              </tr>
            </thead>
            <tbody>
              {assets.map((a) => (
                <tr key={a.id} style={{ borderTop: "1px solid var(--border)" }}>
                  <td style={{ padding: 12 }}>
                    <Link href={`/assets/${a.id}`} style={{ fontWeight: 600, color: "var(--gold-bright)", textDecoration: "none" }}>{a.asset_name}</Link>
                    <div style={{ fontFamily: "monospace", fontSize: 12, color: "var(--text-muted)" }}>{a.asset_code}</div>
                  </td>
                  <td style={{ padding: 12, fontSize: 13, color: "var(--text-muted)" }}>{a.asset_type}</td>
                  <td style={{ padding: 12, fontSize: 13, color: "var(--text-muted)" }}>{assetLabel(a.parent_asset_id)}</td>
                  <td style={{ padding: 12, fontSize: 13, color: "var(--text-muted)" }}>{machineLabel(a.machine_id)}</td>
                  <td style={{ padding: 12, fontSize: 13 }}>
                    {a.status}{a.criticality ? ` / ${a.criticality}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {assets.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13, padding: 12 }}>No assets yet.</p>}
        </div>
      </div>
    </div>
  );
}
