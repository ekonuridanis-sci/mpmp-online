"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";

const DOC_TYPES = ["MANUAL", "DATASHEET", "PID", "DRAWING", "ELECTRICAL_DIAGRAM", "CERTIFICATE", "CALIBRATION_CERTIFICATE", "INSPECTION_REPORT", "COMMISSIONING_REPORT", "MAINTENANCE_MANUAL", "WARRANTY", "OTHER"];
const COST_TYPES = ["CAPEX", "INSTALLATION", "MAINTENANCE", "SPARE_PART", "ENERGY", "SERVICE", "INSPECTION", "CALIBRATION", "OTHER"];
const RELATIONSHIP_TYPES = ["PART_OF", "DEPENDS_ON", "REPLACES"];
const CRITICALITY_LEVELS = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
const IDENTIFIER_TYPES = ["ASSET_CODE", "QR", "BARCODE", "RFID", "SERIAL_NUMBER"];
const CALIBRATION_RESULTS = ["PASS", "FAIL", "ADJUSTED"];
const LIFECYCLE_EVENT_TYPES = ["COMMISSIONING", "RELOCATION", "MODIFICATION", "REPLACEMENT", "DECOMMISSIONING", "DISPOSAL", "OTHER"];

const inputStyle = { padding: 6, border: "1px solid var(--border)", borderRadius: 6 } as const;
const btnStyle = { padding: "6px 10px", background: "var(--surface-active)", color: "var(--text-primary)", border: "none", borderRadius: 6, fontSize: 12, cursor: "pointer" } as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", marginBottom: 20 }}>
      <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>{title}</h2>
      {children}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const color = status === "EXPIRED" || status === "FAIL" ? "var(--error)" : status === "EXPIRING" ? "var(--warning)" : status === "ACTIVE" || status === "PASS" ? "var(--success)" : "var(--text-secondary)";
  const bg = status === "EXPIRED" || status === "FAIL" ? "var(--error-bg)" : status === "EXPIRING" ? "var(--warning-bg)" : status === "ACTIVE" || status === "PASS" ? "var(--success-bg)" : "var(--border)";
  return <span style={{ fontSize: 11, padding: "2px 6px", borderRadius: 999, background: bg, color }}>{status}</span>;
}

export default function AssetDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const [asset, setAsset] = useState<any>(null);
  const [specs, setSpecs] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [warranties, setWarranties] = useState<any[]>([]);
  const [costs, setCosts] = useState<any[]>([]);
  const [relationships, setRelationships] = useState<any[]>([]);
  const [graph, setGraph] = useState<any>(null);
  const [bom, setBom] = useState<any>(null);
  const [criticalityHistory, setCriticalityHistory] = useState<any[]>([]);
  const [identifiers, setIdentifiers] = useState<any[]>([]);
  const [serviceContracts, setServiceContracts] = useState<any[]>([]);
  const [calibrationRecords, setCalibrationRecords] = useState<any[]>([]);
  const [spareParts, setSpareParts] = useState<any[]>([]);
  const [sparePartCatalogue, setSparePartCatalogue] = useState<any[]>([]);
  const [lifecycleEvents, setLifecycleEvents] = useState<any[]>([]);
  const [healthProfile, setHealthProfile] = useState<any>(null);
  const [riskFoundation, setRiskFoundation] = useState<any>(null);
  const [maintenanceHistory, setMaintenanceHistory] = useState<any>(null);
  const [failureHistory, setFailureHistory] = useState<any>(null);
  const [conditionHistory, setConditionHistory] = useState<any>(null);
  const [decommissionCheck, setDecommissionCheck] = useState<any>(null);
  const [allAssets, setAllAssets] = useState<any[]>([]);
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

  const [relRelatedId, setRelRelatedId] = useState("");
  const [relType, setRelType] = useState("PART_OF");
  const [relNotes, setRelNotes] = useState("");

  const [critLevel, setCritLevel] = useState("MEDIUM");
  const [critScore, setCritScore] = useState("");
  const [critCriteria, setCritCriteria] = useState("");

  const [identType, setIdentType] = useState("QR");
  const [identValue, setIdentValue] = useState("");

  const [scProvider, setScProvider] = useState("");
  const [scType, setScType] = useState("");
  const [scStart, setScStart] = useState("");
  const [scEnd, setScEnd] = useState("");

  const [calDate, setCalDate] = useState("");
  const [calResult, setCalResult] = useState("PASS");
  const [calBy, setCalBy] = useState("");

  const [spPartId, setSpPartId] = useState("");
  const [spQty, setSpQty] = useState("1");

  const [lcType, setLcType] = useState("MODIFICATION");
  const [lcDate, setLcDate] = useState("");
  const [lcDescription, setLcDescription] = useState("");

  const [replaceTargetId, setReplaceTargetId] = useState("");
  const [decommissionOverride, setDecommissionOverride] = useState(false);
  const [decommissionReason, setDecommissionReason] = useState("");

  function load() {
    api.getAsset(id).then(setAsset).catch((e) => setError(e.message));
    api.listAssetSpecifications(id).then(setSpecs);
    api.listAssetDocuments(id).then(setDocuments);
    api.listAssetWarranties(id).then(setWarranties);
    api.listAssetCosts(id).then(setCosts);
    api.listAssetRelationships(id).then(setRelationships);
    api.getAssetDependencyGraph(id).then(setGraph).catch(() => {});
    api.getAssetBillOfMaterials(id).then(setBom).catch(() => {});
    api.listAssetCriticalityHistory(id).then(setCriticalityHistory);
    api.listAssetIdentifiers(id).then(setIdentifiers);
    api.listAssetServiceContracts(id).then(setServiceContracts);
    api.listAssetCalibrationRecords(id).then(setCalibrationRecords);
    api.listAssetSpareParts(id).then(setSpareParts);
    api.listAssetLifecycleEvents(id).then(setLifecycleEvents);
    api.getAssetHealthProfile(id).then(setHealthProfile).catch(() => {});
    api.getAssetRiskFoundation(id).then(setRiskFoundation).catch(() => {});
    api.getAssetMaintenanceHistory(id).then(setMaintenanceHistory).catch(() => {});
    api.getAssetFailureHistory(id).then(setFailureHistory).catch(() => {});
    api.getAssetConditionHistory(id).then(setConditionHistory).catch(() => {});
    api.checkAssetDecommission(id).then(setDecommissionCheck).catch(() => {});
  }

  useEffect(() => {
    load();
    api.listAssets().then(setAllAssets);
    api.listSpareParts().then(setSparePartCatalogue);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  function withError(fn: () => Promise<void>) {
    return async () => {
      setError(null);
      try {
        await fn();
        load();
      } catch (e: any) {
        setError(e.message);
      }
    };
  }

  const addSpec = withError(async () => {
    await api.createAssetSpecification(id, {
      specification_code: specCode, specification_name: specName, value: specValue,
      unit: specUnit || undefined, effective_date: new Date().toISOString().slice(0, 10),
    });
    setSpecCode(""); setSpecName(""); setSpecValue(""); setSpecUnit("");
  });

  const addDocument = withError(async () => {
    await api.createAssetDocument(id, { document_type: docType, title: docTitle, reference_url: docUrl || undefined });
    setDocTitle(""); setDocUrl("");
  });

  const addWarranty = withError(async () => {
    await api.createAssetWarranty(id, { provider: warrantyProvider, warranty_type: warrantyType, start_date: warrantyStart, end_date: warrantyEnd });
    setWarrantyProvider(""); setWarrantyType(""); setWarrantyStart(""); setWarrantyEnd("");
  });

  const addCost = withError(async () => {
    await api.createAssetCost(id, { cost_type: costType, description: costDescription || undefined, amount: Number(costAmount), incurred_at: new Date().toISOString() });
    setCostAmount(""); setCostDescription("");
  });

  const addRelationship = withError(async () => {
    await api.createAssetRelationship(id, { related_asset_id: relRelatedId, relationship_type: relType, notes: relNotes || undefined });
    setRelRelatedId(""); setRelNotes("");
  });

  const endRelationship = (relId: string) => withError(async () => {
    await api.endAssetRelationship(relId);
  })();

  const recordCriticality = withError(async () => {
    await api.recordAssetCriticality(id, { criticality_level: critLevel, score: critScore ? Number(critScore) : undefined, criteria: critCriteria });
    setCritScore(""); setCritCriteria("");
  });

  const addIdentifier = withError(async () => {
    await api.createAssetIdentifier(id, { identifier_type: identType, value: identValue });
    setIdentValue("");
  });

  const addServiceContract = withError(async () => {
    await api.createAssetServiceContract(id, { provider: scProvider, contract_type: scType, start_date: scStart, end_date: scEnd });
    setScProvider(""); setScType(""); setScStart(""); setScEnd("");
  });

  const addCalibrationRecord = withError(async () => {
    await api.createAssetCalibrationRecord(id, { calibration_date: calDate, result_status: calResult, calibrated_by: calBy || undefined });
    setCalDate(""); setCalBy("");
  });

  const addSparePart = withError(async () => {
    await api.linkAssetSparePart(id, { spare_part_id: spPartId, quantity_required: Number(spQty) });
    setSpPartId(""); setSpQty("1");
  });

  const addLifecycleEvent = withError(async () => {
    await api.createAssetLifecycleEvent(id, { event_type: lcType, event_date: lcDate, description: lcDescription || undefined });
    setLcDate(""); setLcDescription("");
  });

  const doReplace = withError(async () => {
    await api.replaceAsset(id, { new_asset_id: replaceTargetId });
    setReplaceTargetId("");
  });

  const doDecommission = withError(async () => {
    await api.decommissionAsset(id, { override: decommissionOverride, reason: decommissionReason || undefined });
    setDecommissionReason(""); setDecommissionOverride(false);
  });

  const assetLabel = (assetId: string) => {
    const a = allAssets.find((x) => x.id === assetId);
    return a ? `${a.asset_code} -- ${a.asset_name}` : assetId.slice(0, 8);
  };

  const otherAssets = allAssets.filter((a) => a.id !== id);

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>{asset?.asset_name ?? "Loading..."}</h1>
      <p style={{ color: "var(--text-muted)", marginBottom: 20 }}>
        {asset?.asset_code} &middot; {asset?.asset_type} &middot; {asset?.status}
        {asset?.criticality && <> &middot; criticality: {asset.criticality}</>}
        {asset?.manufacturer && <> &middot; {asset.manufacturer} {asset.model}</>}
      </p>
      {error && <div style={{ color: "var(--error)", marginBottom: 12, fontSize: 13 }}>{error}</div>}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        <Section title="Specifications">
          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            <input value={specCode} onChange={(e) => setSpecCode(e.target.value)} placeholder="Code" style={{ ...inputStyle, width: 100 }} />
            <input value={specName} onChange={(e) => setSpecName(e.target.value)} placeholder="Name" style={{ ...inputStyle, width: 120 }} />
            <input value={specValue} onChange={(e) => setSpecValue(e.target.value)} placeholder="Value" style={{ ...inputStyle, width: 80 }} />
            <input value={specUnit} onChange={(e) => setSpecUnit(e.target.value)} placeholder="Unit" style={{ ...inputStyle, width: 60 }} />
            <button onClick={addSpec} style={btnStyle}>Add</button>
          </div>
          {specs.map((s) => (
            <div key={s.id} style={{ borderBottom: "1px solid var(--border)", padding: "6px 0", fontSize: 13 }}>
              <strong>{s.specification_name}</strong> ({s.specification_code}): {s.value} {s.unit ?? ""}
              <span style={{ color: "var(--text-muted)" }}> &middot; {s.effective_date}</span>
            </div>
          ))}
          {specs.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No specifications yet.</p>}
        </Section>

        <Section title="Documents">
          <p style={{ color: "var(--text-muted)", fontSize: 12, marginBottom: 10 }}>
            Reference entries only -- no file upload/storage backend exists in this ported platform.
          </p>
          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            <select value={docType} onChange={(e) => setDocType(e.target.value)} style={inputStyle}>
              {DOC_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
            </select>
            <input value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="Title" style={{ ...inputStyle, width: 140 }} />
            <input value={docUrl} onChange={(e) => setDocUrl(e.target.value)} placeholder="Reference URL (optional)" style={{ ...inputStyle, width: 160 }} />
            <button onClick={addDocument} style={btnStyle}>Add</button>
          </div>
          {documents.map((d) => (
            <div key={d.id} style={{ borderBottom: "1px solid var(--border)", padding: "6px 0", fontSize: 13 }}>
              <strong>{d.title}</strong> <span style={{ color: "var(--text-muted)" }}>({d.document_type})</span>
              {d.reference_url && <> &middot; <a href={d.reference_url} target="_blank" rel="noreferrer">link</a></>}
            </div>
          ))}
          {documents.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No documents yet.</p>}
        </Section>

        <Section title="Warranties">
          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            <input value={warrantyProvider} onChange={(e) => setWarrantyProvider(e.target.value)} placeholder="Provider" style={{ ...inputStyle, width: 110 }} />
            <input value={warrantyType} onChange={(e) => setWarrantyType(e.target.value)} placeholder="Type" style={{ ...inputStyle, width: 90 }} />
            <input type="date" value={warrantyStart} onChange={(e) => setWarrantyStart(e.target.value)} style={inputStyle} />
            <input type="date" value={warrantyEnd} onChange={(e) => setWarrantyEnd(e.target.value)} style={inputStyle} />
            <button onClick={addWarranty} style={btnStyle}>Add</button>
          </div>
          {warranties.map((w) => (
            <div key={w.id} style={{ borderBottom: "1px solid var(--border)", padding: "6px 0", fontSize: 13 }}>
              <strong>{w.provider}</strong> ({w.warranty_type}) &middot; {w.start_date} &rarr; {w.end_date}{" "}
              <StatusBadge status={w.status} />
            </div>
          ))}
          {warranties.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No warranties yet.</p>}
        </Section>

        <Section title="Costs">
          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            <select value={costType} onChange={(e) => setCostType(e.target.value)} style={inputStyle}>
              {COST_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
            </select>
            <input type="number" value={costAmount} onChange={(e) => setCostAmount(e.target.value)} placeholder="Amount" style={{ ...inputStyle, width: 90 }} />
            <input value={costDescription} onChange={(e) => setCostDescription(e.target.value)} placeholder="Description" style={{ ...inputStyle, width: 140 }} />
            <button onClick={addCost} style={btnStyle}>Add</button>
          </div>
          {costs.map((c) => (
            <div key={c.id} style={{ borderBottom: "1px solid var(--border)", padding: "6px 0", fontSize: 13 }}>
              <strong>{c.currency} {c.amount}</strong> ({c.cost_type}) {c.description && <>&middot; {c.description}</>}
            </div>
          ))}
          {costs.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No costs logged yet.</p>}
        </Section>

        <Section title="Criticality">
          <p style={{ color: "var(--text-muted)", fontSize: 12, marginBottom: 10 }}>
            Criticality can only be set by recording an assessment here -- it is never editable directly on the
            asset record.
          </p>
          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            <select value={critLevel} onChange={(e) => setCritLevel(e.target.value)} style={inputStyle}>
              {CRITICALITY_LEVELS.map((c) => (<option key={c} value={c}>{c}</option>))}
            </select>
            <input type="number" value={critScore} onChange={(e) => setCritScore(e.target.value)} placeholder="Score (optional)" style={{ ...inputStyle, width: 110 }} />
            <input value={critCriteria} onChange={(e) => setCritCriteria(e.target.value)} placeholder="Criteria / rationale" style={{ ...inputStyle, width: 180 }} />
            <button onClick={recordCriticality} style={btnStyle}>Record assessment</button>
          </div>
          {criticalityHistory.map((c) => (
            <div key={c.id} style={{ borderBottom: "1px solid var(--border)", padding: "6px 0", fontSize: 13 }}>
              <strong>{c.criticality_level}</strong>{c.score !== null && c.score !== undefined && <> ({c.score})</>} &middot; {c.criteria}
              <span style={{ color: "var(--text-muted)" }}> &middot; {c.assessed_at}</span>
            </div>
          ))}
          {criticalityHistory.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No assessments yet -- criticality is unset.</p>}
        </Section>

        <Section title="Identifiers">
          <p style={{ color: "var(--text-muted)", fontSize: 12, marginBottom: 10 }}>
            ASSET_CODE values may repeat across organizations; QR/BARCODE/RFID/SERIAL_NUMBER values must be
            globally unique. No QR/barcode image generation in this port.
          </p>
          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            <select value={identType} onChange={(e) => setIdentType(e.target.value)} style={inputStyle}>
              {IDENTIFIER_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
            </select>
            <input value={identValue} onChange={(e) => setIdentValue(e.target.value)} placeholder="Value" style={{ ...inputStyle, width: 160 }} />
            <button onClick={addIdentifier} style={btnStyle}>Add</button>
          </div>
          {identifiers.map((i) => (
            <div key={i.id} style={{ borderBottom: "1px solid var(--border)", padding: "6px 0", fontSize: 13 }}>
              <strong>{i.identifier_type}</strong>: {i.value} {i.is_primary && <span style={{ color: "var(--gold-bright)" }}>(primary)</span>}
            </div>
          ))}
          {identifiers.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No identifiers yet.</p>}
        </Section>

        <Section title="Relationships">
          <p style={{ color: "var(--text-muted)", fontSize: 12, marginBottom: 10 }}>
            Create + end only -- no edit-with-versioning. &ldquo;asset PART_OF related&rdquo; means this/that asset
            is the component; &ldquo;DEPENDS_ON&rdquo; means the subject depends on the related asset;
            &ldquo;REPLACES&rdquo; means the subject is the newer asset.
          </p>
          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            <select value={relType} onChange={(e) => setRelType(e.target.value)} style={inputStyle}>
              {RELATIONSHIP_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
            </select>
            <select value={relRelatedId} onChange={(e) => setRelRelatedId(e.target.value)} style={{ ...inputStyle, width: 200 }}>
              <option value="">-- select related asset --</option>
              {otherAssets.map((a) => (<option key={a.id} value={a.id}>{a.asset_code} -- {a.asset_name}</option>))}
            </select>
            <input value={relNotes} onChange={(e) => setRelNotes(e.target.value)} placeholder="Notes (optional)" style={{ ...inputStyle, width: 140 }} />
            <button onClick={addRelationship} style={btnStyle}>Add</button>
          </div>
          {relationships.map((r) => (
            <div key={r.id} style={{ borderBottom: "1px solid var(--border)", padding: "6px 0", fontSize: 13, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>
                <strong>{assetLabel(r.asset_id)}</strong> {r.relationship_type} <strong>{assetLabel(r.related_asset_id)}</strong>{" "}
                <StatusBadge status={r.status} />
                {r.notes && <span style={{ color: "var(--text-muted)" }}> &middot; {r.notes}</span>}
              </span>
              {r.status === "ACTIVE" && (
                <button onClick={() => endRelationship(r.id)} style={{ ...btnStyle, background: "var(--surface)", color: "var(--error)", border: "1px solid var(--error)" }}>End</button>
              )}
            </div>
          ))}
          {relationships.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No relationships yet.</p>}
        </Section>

        <Section title="Dependency graph">
          <p style={{ color: "var(--text-muted)", fontSize: 12, marginBottom: 10 }}>{graph?.note}</p>
          {graph && graph.edges.length > 0 ? (
            <div>
              {graph.edges.map((e: any) => (
                <div key={e.id} style={{ fontSize: 13, padding: "4px 0" }}>
                  {assetLabel(e.asset_id)} &rarr; <strong>{e.relationship_type}</strong> &rarr; {assetLabel(e.related_asset_id)}
                </div>
              ))}
              {graph.truncated && <p style={{ color: "var(--warning)", fontSize: 12, marginTop: 8 }}>Graph truncated at max depth -- more relationships may exist beyond this point.</p>}
            </div>
          ) : (
            <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No linked assets found.</p>
          )}
        </Section>

        <Section title="Bill of materials">
          <p style={{ color: "var(--text-muted)", fontSize: 12, marginBottom: 10 }}>
            Derived from PART_OF relationships plus linked spare parts -- no separate BOM table exists.
          </p>
          {bom && bom.lines.length > 0 ? (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: "left", color: "var(--text-muted)" }}>
                  <th style={{ padding: "4px 0" }}>Part</th>
                  <th>Qty</th>
                  <th>Via</th>
                </tr>
              </thead>
              <tbody>
                {bom.lines.map((l: any, idx: number) => (
                  <tr key={idx} style={{ borderTop: "1px solid var(--border)" }}>
                    <td style={{ padding: "4px 0" }}>{l.part_number} -- {l.name}</td>
                    <td>{l.quantity_required}</td>
                    <td style={{ color: "var(--text-muted)" }}>{l.via_asset_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No spare parts found via this asset&apos;s component tree.</p>
          )}
          {bom?.truncated && <p style={{ color: "var(--warning)", fontSize: 12, marginTop: 8 }}>Component tree truncated at max depth.</p>}
        </Section>

        <Section title="Service contracts">
          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            <input value={scProvider} onChange={(e) => setScProvider(e.target.value)} placeholder="Provider" style={{ ...inputStyle, width: 110 }} />
            <input value={scType} onChange={(e) => setScType(e.target.value)} placeholder="Contract type" style={{ ...inputStyle, width: 110 }} />
            <input type="date" value={scStart} onChange={(e) => setScStart(e.target.value)} style={inputStyle} />
            <input type="date" value={scEnd} onChange={(e) => setScEnd(e.target.value)} style={inputStyle} />
            <button onClick={addServiceContract} style={btnStyle}>Add</button>
          </div>
          {serviceContracts.map((c) => (
            <div key={c.id} style={{ borderBottom: "1px solid var(--border)", padding: "6px 0", fontSize: 13 }}>
              <strong>{c.provider}</strong> ({c.contract_type}) &middot; {c.start_date} &rarr; {c.end_date} <StatusBadge status={c.status} />
            </div>
          ))}
          {serviceContracts.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No service contracts yet.</p>}
        </Section>

        <Section title="Calibration records">
          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            <input type="date" value={calDate} onChange={(e) => setCalDate(e.target.value)} style={inputStyle} />
            <select value={calResult} onChange={(e) => setCalResult(e.target.value)} style={inputStyle}>
              {CALIBRATION_RESULTS.map((r) => (<option key={r} value={r}>{r}</option>))}
            </select>
            <input value={calBy} onChange={(e) => setCalBy(e.target.value)} placeholder="Calibrated by (optional)" style={{ ...inputStyle, width: 150 }} />
            <button onClick={addCalibrationRecord} style={btnStyle}>Add</button>
          </div>
          {calibrationRecords.map((c) => (
            <div key={c.id} style={{ borderBottom: "1px solid var(--border)", padding: "6px 0", fontSize: 13 }}>
              {c.calibration_date} <StatusBadge status={c.result_status} /> {c.calibrated_by && <>&middot; {c.calibrated_by}</>}
              {c.next_due_date && <span style={{ color: "var(--text-muted)" }}> &middot; next due {c.next_due_date}</span>}
            </div>
          ))}
          {calibrationRecords.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No calibration records yet.</p>}
        </Section>

        <Section title="Spare parts">
          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            <select value={spPartId} onChange={(e) => setSpPartId(e.target.value)} style={{ ...inputStyle, width: 200 }}>
              <option value="">-- select spare part --</option>
              {sparePartCatalogue.map((p) => (<option key={p.id} value={p.id}>{p.part_number} -- {p.name}</option>))}
            </select>
            <input type="number" value={spQty} onChange={(e) => setSpQty(e.target.value)} placeholder="Qty" style={{ ...inputStyle, width: 70 }} />
            <button onClick={addSparePart} style={btnStyle}>Link</button>
          </div>
          {spareParts.map((s) => (
            <div key={s.id} style={{ borderBottom: "1px solid var(--border)", padding: "6px 0", fontSize: 13 }}>
              {s.part_number ?? s.spare_part_id} &middot; qty required: {s.quantity_required}
            </div>
          ))}
          {spareParts.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No spare parts linked yet.</p>}
        </Section>

        <Section title="Lifecycle events">
          <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
            <select value={lcType} onChange={(e) => setLcType(e.target.value)} style={inputStyle}>
              {LIFECYCLE_EVENT_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
            </select>
            <input type="date" value={lcDate} onChange={(e) => setLcDate(e.target.value)} style={inputStyle} />
            <input value={lcDescription} onChange={(e) => setLcDescription(e.target.value)} placeholder="Description (optional)" style={{ ...inputStyle, width: 160 }} />
            <button onClick={addLifecycleEvent} style={btnStyle}>Add</button>
          </div>
          {lifecycleEvents.map((e) => (
            <div key={e.id} style={{ borderBottom: "1px solid var(--border)", padding: "6px 0", fontSize: 13 }}>
              <strong>{e.event_type}</strong> &middot; {e.event_date} {e.description && <>&middot; {e.description}</>}
            </div>
          ))}
          {lifecycleEvents.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No lifecycle events recorded yet.</p>}
        </Section>

        <Section title="Health profile">
          <p style={{ fontSize: 13 }}>Score: <strong>{healthProfile?.health_score ?? "null"}</strong></p>
          <p style={{ color: "var(--text-muted)", fontSize: 12, marginTop: 6 }}>{healthProfile?.health_score_note}</p>
        </Section>

        <Section title="Risk foundation">
          <p style={{ fontSize: 13 }}>Score: <strong>{riskFoundation?.risk_score ?? "null"}</strong></p>
          <p style={{ color: "var(--text-muted)", fontSize: 12, marginTop: 6 }}>{riskFoundation?.risk_score_note}</p>
        </Section>

        <Section title="Maintenance history">
          {maintenanceHistory?.linked === false ? (
            <p style={{ color: "var(--text-muted)", fontSize: 13 }}>{maintenanceHistory.detail}</p>
          ) : maintenanceHistory ? (
            <div style={{ fontSize: 13 }}>
              <p style={{ color: "var(--text-muted)" }}>{maintenanceHistory.work_orders?.length ?? 0} work order(s), {maintenanceHistory.requests?.length ?? 0} request(s)</p>
              {maintenanceHistory.work_orders?.slice(0, 5).map((w: any) => (
                <div key={w.id} style={{ borderBottom: "1px solid var(--border)", padding: "4px 0" }}>{w.title} <StatusBadge status={w.status} /></div>
              ))}
            </div>
          ) : (
            <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Loading...</p>
          )}
        </Section>

        <Section title="Failure history">
          {failureHistory?.linked === false ? (
            <p style={{ color: "var(--text-muted)", fontSize: 13 }}>{failureHistory.detail}</p>
          ) : failureHistory ? (
            failureHistory.events?.length > 0 ? failureHistory.events.map((f: any) => (
              <div key={f.id} style={{ borderBottom: "1px solid var(--border)", padding: "6px 0", fontSize: 13 }}>
                <strong>{f.code}</strong> &middot; {f.cause_label} &middot; {f.severity}
                <span style={{ color: "var(--text-muted)" }}> &middot; {f.detected_at}</span>
              </div>
            )) : <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No failure events recorded.</p>
          ) : (
            <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Loading...</p>
          )}
        </Section>

        <Section title="Condition monitoring history">
          {conditionHistory?.linked === false ? (
            <p style={{ color: "var(--text-muted)", fontSize: 13 }}>{conditionHistory.detail}</p>
          ) : conditionHistory ? (
            conditionHistory.results?.length > 0 ? conditionHistory.results.map((r: any) => (
              <div key={r.id} style={{ borderBottom: "1px solid var(--border)", padding: "6px 0", fontSize: 13 }}>
                <strong>{r.rule_name}</strong> &middot; score {r.score} ({r.score_band}) <StatusBadge status={r.status} />
              </div>
            )) : <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No diagnostic results recorded.</p>
          ) : (
            <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Loading...</p>
          )}
        </Section>

        <Section title="Replace">
          <p style={{ color: "var(--text-muted)", fontSize: 12, marginBottom: 10 }}>
            Creates a REPLACES relationship and retires this asset -- its full history (specs, documents,
            warranties, costs) is kept exactly as-is, just hanging off a retired asset.
          </p>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <select value={replaceTargetId} onChange={(e) => setReplaceTargetId(e.target.value)} style={{ ...inputStyle, width: 220 }}>
              <option value="">-- select replacement asset --</option>
              {otherAssets.map((a) => (<option key={a.id} value={a.id}>{a.asset_code} -- {a.asset_name}</option>))}
            </select>
            <button onClick={doReplace} disabled={!replaceTargetId} style={btnStyle}>Replace with selected asset</button>
          </div>
        </Section>

        <Section title="Decommission">
          {decommissionCheck && (
            <div style={{ marginBottom: 10 }}>
              {decommissionCheck.safe_to_decommission ? (
                <p style={{ color: "var(--success)", fontSize: 13 }}>No blockers -- safe to decommission.</p>
              ) : (
                <div>
                  <p style={{ color: "var(--error)", fontSize: 13, marginBottom: 6 }}>{decommissionCheck.blockers.length} blocker(s):</p>
                  {decommissionCheck.blockers.map((b: any, idx: number) => (
                    <div key={idx} style={{ fontSize: 12, color: "var(--warning)", padding: "2px 0" }}>&bull; {b.message}</div>
                  ))}
                </div>
              )}
            </div>
          )}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            <input value={decommissionReason} onChange={(e) => setDecommissionReason(e.target.value)} placeholder="Reason (optional)" style={{ ...inputStyle, width: 180 }} />
            {decommissionCheck && !decommissionCheck.safe_to_decommission && (
              <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 4 }}>
                <input type="checkbox" checked={decommissionOverride} onChange={(e) => setDecommissionOverride(e.target.checked)} />
                Override blockers
              </label>
            )}
            <button
              onClick={doDecommission}
              disabled={decommissionCheck && !decommissionCheck.safe_to_decommission && !decommissionOverride}
              style={{ ...btnStyle, background: "var(--error)" }}
            >
              Decommission
            </button>
          </div>
        </Section>
      </div>
    </div>
  );
}
