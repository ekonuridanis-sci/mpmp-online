"use client";
import { useRef, useState } from "react";
import { api } from "@/lib/api";

export default function DataImportPage() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onUpload() {
    const file = fileInput.current?.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await api.uploadBoilerDaily(file);
      setResult(res);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 20 }}>Data Import</h1>
      <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", maxWidth: 560 }}>
        <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 16 }}>
          Upload a daily boiler data sheet (one row per day). Each valid row becomes a real
          measurement batch, validated and calculated automatically.
        </p>
        <a
          href={api.downloadUrl("/imports/templates/boiler-daily")}
          onClick={(e) => {
            e.preventDefault();
            fetch(api.downloadUrl("/imports/templates/boiler-daily"), { headers: api.authHeaders() })
              .then((r) => r.blob())
              .then((blob) => {
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = "boiler_daily_template.xlsx";
                a.click();
                URL.revokeObjectURL(url);
              });
          }}
          style={{ display: "inline-block", marginBottom: 16, color: "var(--gold-bright)", fontWeight: 600, textDecoration: "none", fontSize: 13 }}
        >
          Download template (.xlsx) &darr;
        </a>
        <br />
        <input type="file" accept=".xlsx" ref={fileInput} style={{ marginBottom: 12 }} />
        <br />
        <button onClick={onUpload} disabled={busy} style={{ padding: "8px 14px", background: "var(--gold)", color: "var(--on-gold)", border: "none", borderRadius: 6, fontWeight: 600 }}>
          {busy ? "Uploading..." : "Upload & import"}
        </button>

        {error && <div style={{ color: "var(--error)", marginTop: 12, fontSize: 13 }}>{error}</div>}
        {result && (
          <div style={{ marginTop: 16 }}>
            <div style={{ fontWeight: 600, marginBottom: 6, fontSize: 13 }}>{result.summary}</div>
            {result.created_batches.map((b: any) => (
              <div key={b.batch_id} style={{ fontSize: 12, color: "var(--success)" }}>Row {b.row}: {b.machine_code} -- {b.batch_code} imported &amp; calculated</div>
            ))}
            {result.errors.map((e: any, i: number) => (
              <div key={i} style={{ fontSize: 12, color: "var(--error)" }}>Row {e.row}: {e.error}</div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
