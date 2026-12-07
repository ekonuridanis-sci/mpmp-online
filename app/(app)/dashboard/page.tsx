"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

export default function DashboardPage() {
  const [summary, setSummary] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.dashboardSummary().then(setSummary).catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 20 }}>Dashboard</h1>
      {error && <div style={{ color: "var(--error)" }}>{error}</div>}
      {summary && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginBottom: 24 }}>
          <Tile label="Machines" value={summary.machine_count} />
          <Tile label="Measurement batches" value={summary.batch_count} />
          <Tile
            label="Avg. boiler efficiency"
            value={summary.average_boiler_efficiency_pct != null ? `${summary.average_boiler_efficiency_pct.toFixed(1)}%` : "No data yet"}
          />
        </div>
      )}
      <Link href="/machines" style={{ color: "var(--gold-bright)", fontWeight: 600, textDecoration: "none" }}>
        Go to Boiler Monitoring &rarr;
      </Link>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: any }) {
  return (
    <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
      <div style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 700 }}>{value}</div>
    </div>
  );
}
