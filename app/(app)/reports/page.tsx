"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function ReportsPage() {
  const [machines, setMachines] = useState<any[]>([]);

  useEffect(() => {
    api.listMachines().then(setMachines);
  }, []);

  function download(machineId: string, code: string) {
    fetch(api.downloadUrl(`/machines/${machineId}/report.xlsx`), { headers: api.authHeaders() })
      .then((r) => r.blob())
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${code}_report.xlsx`;
        a.click();
        URL.revokeObjectURL(url);
      });
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 20 }}>Reports</h1>
      <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)", maxWidth: 560 }}>
        <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 16 }}>
          Download every calculated KPI result for a machine (all batches) as an Excel file.
        </p>
        {machines.map((m) => (
          <div key={m.id} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
            <span style={{ fontSize: 13 }}>{m.code} -- {m.name}</span>
            <button onClick={() => download(m.id, m.code)} style={{ background: "none", border: "1px solid var(--border)", borderRadius: 4, padding: "4px 10px", cursor: "pointer", fontSize: 12 }}>
              Download .xlsx
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
