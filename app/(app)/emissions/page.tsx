"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function EmissionDashboardPage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.emissionsSummary().then(setData).catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Emission Dashboard</h1>
      <p style={{ color: "var(--text-muted)", marginBottom: 20, fontSize: 13 }}>
        Scope 1 stationary-combustion CO2e per machine (demo emission factors), from each machine&apos;s latest calculated batch.
      </p>
      {error && <div style={{ color: "var(--error)" }}>{error}</div>}
      {data && (
        <>
          <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, marginBottom: 20, boxShadow: "0 1px 3px var(--shadow)", maxWidth: 300 }}>
            <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Total CO2e (latest batches)</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{data.total_co2e_kg.toFixed(1)} kg</div>
          </div>
          <div style={{ background: "var(--surface)", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px var(--shadow)" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
                  <th style={{ padding: 12, fontSize: 13 }}>Machine</th>
                  <th style={{ padding: 12, fontSize: 13 }}>CO2e</th>
                </tr>
              </thead>
              <tbody>
                {data.machines.map((m: any) => (
                  <tr key={m.machine_id} style={{ borderTop: "1px solid var(--border)" }}>
                    <td style={{ padding: 12, fontSize: 13 }}>{m.machine_code}</td>
                    <td style={{ padding: 12, fontSize: 13 }}>{m.co2e_kg != null ? `${m.co2e_kg.toFixed(1)} kg CO2e` : "No data available for the selected period."}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
