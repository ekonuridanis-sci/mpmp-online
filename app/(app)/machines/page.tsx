"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

export default function MachinesPage() {
  const [machines, setMachines] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listMachines().then(setMachines).catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 20 }}>Boiler Monitoring — Machines</h1>
      {error && <div style={{ color: "var(--error)" }}>{error}</div>}
      <div style={{ background: "var(--surface)", borderRadius: 10, overflow: "hidden", boxShadow: "0 1px 3px var(--shadow)" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "var(--surface-hover)", textAlign: "left" }}>
              <th style={{ padding: 12, fontSize: 13 }}>Code</th>
              <th style={{ padding: 12, fontSize: 13 }}>Name</th>
              <th style={{ padding: 12, fontSize: 13 }}>Rated capacity</th>
              <th style={{ padding: 12, fontSize: 13 }}>Status</th>
              <th style={{ padding: 12, fontSize: 13 }}></th>
            </tr>
          </thead>
          <tbody>
            {machines.map((m) => (
              <tr key={m.id} style={{ borderTop: "1px solid var(--border)" }}>
                <td style={{ padding: 12, fontWeight: 600 }}>
                  {m.code}
                  {m.is_demo && (
                    <span style={{ marginLeft: 8, fontSize: 11, background: "var(--warning-bg)", color: "var(--warning)", padding: "2px 6px", borderRadius: 4 }}>
                      DEMO
                    </span>
                  )}
                </td>
                <td style={{ padding: 12 }}>{m.name}</td>
                <td style={{ padding: 12 }}>
                  {m.rated_capacity} {m.rated_capacity_unit}
                </td>
                <td style={{ padding: 12 }}>{m.status}</td>
                <td style={{ padding: 12 }}>
                  <Link href={`/machines/${m.id}`} style={{ color: "var(--gold-bright)", fontWeight: 600, textDecoration: "none" }}>
                    Open &rarr;
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
