"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";

const DOC_TYPES = ["MANUAL", "DATASHEET", "PID", "DRAWING", "ELECTRICAL_DIAGRAM", "CERTIFICATE", "CALIBRATION_CERTIFICATE", "INSPECTION_REPORT", "COMMISSIONING_REPORT", "MAINTENANCE_MANUAL", "WARRANTY", "OTHER"];
const COST_TYPES = ["CAPEX", "INSTALLATION", "MAINTENANCE", "SPARE_PART", "ENERGY", "SERVICE", "INSPECTION", "CALIBRATION", "OTHER"];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "#fff", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px rgba(0,0,0,0.1)", marginBottom: 20 }}>
      <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>{title}</h2>
      {children}
    </div>
  );
}

export default function AssetDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const [asset, setAsset] = useState<any>(null);
  const [specs, setSpecs] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [warranties, setWarranties] = useState<any[]>([]);
  const [costs, setCosts] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [specCode, setSpecCode] = useState("");
  const [specName, setSpecName] = useState("");
  const [specValue, setSpecValue] = useState("");
  const [specUnit, setSpecUnit] = useState("");

  const [docType, setDocType] = useState("MANUAL");
  const [docTitle, setDocTitle] = useState("");
  const [docUrl, setDocUrl] = useState("");

  const [warrantyProvider, setWarrantyProvider] = useState("");
  const [warrantyType, setWarrantyType] = useState("");
  const [warrantyStart, setWarrantyStart] = useState("");
  const [warrantyEnd, setWarrantyEnd] = useState("");

  const [costType, setCostType] = useState("MAINTENANCE");
  const [costAmount, setCostAmount] = useState("");
  const [costDescription, setCostDescription] = useState("");

  function load() {
    api.getAsset(id).then(setAsset).catch((e) => setError(e.message));
    api.listAssetSpecifications(id).then(setSpecs);
    api.listAssetDocuments(id).then(setDocuments);
    api.listAssetWarranties(id).then(setWarranties);
    api.listAssetCosts(id).then(setCosts);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function addSpec() {
    setError(null);
    try {
      await api.createAssetSpecification(id, {
        specification_code: specCode, specification_name: specName, value: specValue,
        unit: specUnit || undefined, effective_date: new Date().toISOString().slice(0, 10),
      });
      setSpecCode(""); setSpecName(""); setSpecValue(""); setSpecUnit("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function addDocument() {
    setError(null);
    try {
      await api.createAssetDocument(id, { document_type: docType, title: docTitle, reference_url: docUrl || undefined });
      setDocTitle(""); setDocUrl("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function addWarranty() {
    setError(null);
    try {
      await api.createAssetWarranty(id, { provider: warrantyProvider, warranty_type: warrantyType, start_date: warrantyStart, end_date: warrantyEnd });
      setWarrantyProvider(""); setWarrantyType(""); setWarrantyStart(""); setWarrantyEnd("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function addCost() {
    setError(null);
    try {
      await api.createAssetCost(id, { cost_type: costType, description: costDescription || undefined, amount: Number(costAmount), incurred_at: new Date().toISOString() });
      setCostAmount(""); setCostDescription("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>{asset?.asset_name ?? "Loading..."}</h1>
      <p style={{ color: "#64748b", marginBottom: 20 }}>
        {asset?.asset_code} &middot; {asset?.asset_type} &middot; {asset?.status}
        {asset?.manufacturer && <> &middot; {asset.manufacturer} {asset.model}</>}
      </p>
      {error && <div style={{ color: "#dc2626", marginBottom: 12, fontSize: 13 }}>{error}</div>}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        <Section title="Specifications">
          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            <input value={specCode} onChange={(e) => setSpecCode(e.target.value)} placeholder="Code" style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6, width: 100 }} />
            <input value={specName} onChange={(e) => setSpecName(e.target.value)} placeholder="Name" style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6, width: 120 }} />
            <input value={specValue} onChange={(e) => setSpecValue(e.target.value)} placeholder="Value" style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6, width: 80 }} />
            <input value={specUnit} onChange={(e) => setSpecUnit(e.target.value)} placeholder="Unit" style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6, width: 60 }} />
            <button onClick={addSpec} style={{ padding: "6px 10px", background: "#1e293b", color: "#fff", border: "none", borderRadius: 6, fontSize: 12 }}>Add</button>
          </div>
          {specs.map((s) => (
            <div key={s.id} style={{ borderBottom: "1px solid #f1f5f9", padding: "6px 0", fontSize: 13 }}>
              <strong>{s.specification_name}</strong> ({s.specification_code}): {s.value} {s.unit ?? ""}
              <span style={{ color: "#94a3b8" }}> &middot; {s.effective_date}</span>
            </div>
          ))}
          {specs.length === 0 && <p style={{ color: "#94a3b8", fontSize: 13 }}>No specifications yet.</p>}
        </Section>

        <Section title="Documents">
          <p style={{ color: "#94a3b8", fontSize: 12, marginBottom: 10 }}>
            Reference entries only -- no file upload/storage backend exists in this ported platform.
          </p>
          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            <select value={docType} onChange={(e) => setDocType(e.target.value)} style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6 }}>
              {DOC_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
            </select>
            <input value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="Title" style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6, width: 140 }} />
            <input value={docUrl} onChange={(e) => setDocUrl(e.target.value)} placeholder="Reference URL (optional)" style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6, width: 160 }} />
            <button onClick={addDocument} style={{ padding: "6px 10px", background: "#1e293b", color: "#fff", border: "none", borderRadius: 6, fontSize: 12 }}>Add</button>
          </div>
          {documents.map((d) => (
            <div key={d.id} style={{ borderBottom: "1px solid #f1f5f9", padding: "6px 0", fontSize: 13 }}>
              <strong>{d.title}</strong> <span style={{ color: "#94a3b8" }}>({d.document_type})</span>
              {d.reference_url && <> &middot; <a href={d.reference_url} target="_blank" rel="noreferrer">link</a></>}
            </div>
          ))}
          {documents.length === 0 && <p style={{ color: "#94a3b8", fontSize: 13 }}>No documents yet.</p>}
        </Section>

        <Section title="Warranties">
          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            <input value={warrantyProvider} onChange={(e) => setWarrantyProvider(e.target.value)} placeholder="Provider" style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6, width: 110 }} />
            <input value={warrantyType} onChange={(e) => setWarrantyType(e.target.value)} placeholder="Type" style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6, width: 90 }} />
            <input type="date" value={warrantyStart} onChange={(e) => setWarrantyStart(e.target.value)} style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6 }} />
            <input type="date" value={warrantyEnd} onChange={(e) => setWarrantyEnd(e.target.value)} style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6 }} />
            <button onClick={addWarranty} style={{ padding: "6px 10px", background: "#1e293b", color: "#fff", border: "none", borderRadius: 6, fontSize: 12 }}>Add</button>
          </div>
          {warranties.map((w) => (
            <div key={w.id} style={{ borderBottom: "1px solid #f1f5f9", padding: "6px 0", fontSize: 13 }}>
              <strong>{w.provider}</strong> ({w.warranty_type}) &middot; {w.start_date} &rarr; {w.end_date}{" "}
              <span style={{ fontSize: 11, padding: "2px 6px", borderRadius: 999, background: w.status === "EXPIRED" ? "#fef2f2" : w.status === "EXPIRING" ? "#fffbeb" : "#ecfdf5", color: w.status === "EXPIRED" ? "#b91c1c" : w.status === "EXPIRING" ? "#92400e" : "#047857" }}>
                {w.status}
              </span>
            </div>
          ))}
          {warranties.length === 0 && <p style={{ color: "#94a3b8", fontSize: 13 }}>No warranties yet.</p>}
        </Section>

        <Section title="Costs">
          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            <select value={costType} onChange={(e) => setCostType(e.target.value)} style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6 }}>
              {COST_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
            </select>
            <input type="number" value={costAmount} onChange={(e) => setCostAmount(e.target.value)} placeholder="Amount" style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6, width: 90 }} />
            <input value={costDescription} onChange={(e) => setCostDescription(e.target.value)} placeholder="Description" style={{ padding: 6, border: "1px solid #cbd5e1", borderRadius: 6, width: 140 }} />
            <button onClick={addCost} style={{ padding: "6px 10px", background: "#1e293b", color: "#fff", border: "none", borderRadius: 6, fontSize: 12 }}>Add</button>
          </div>
          {costs.map((c) => (
            <div key={c.id} style={{ borderBottom: "1px solid #f1f5f9", padding: "6px 0", fontSize: 13 }}>
              <strong>{c.currency} {c.amount}</strong> ({c.cost_type}) {c.description && <>&middot; {c.description}</>}
            </div>
          ))}
          {costs.length === 0 && <p style={{ color: "#94a3b8", fontSize: 13 }}>No costs logged yet.</p>}
        </Section>
      </div>
    </div>
  );
}
