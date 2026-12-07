"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

// Efficiency Dashboard (batch 20) -- permanent version of the one-off
// Claude Artifact dashboard the user tried out. Every number here comes
// from /api/v1/dashboard/efficiency-series, which is itself built only
// from the app's own real calculation engine (calculation_results via
// fetchKpiSeries) and the app's own real Targets/bands (resolveTarget +
// computeKpiStatus) -- never a client-side recomputation of efficiency.
// Reuses the exact STATUS_COLOR convention already established in
// app/(app)/analytics/page.tsx so a given status always reads the same
// color everywhere in the app.
const STATUS_COLOR: Record<string, { bg: string; fg: string }> = {
  EXCELLENT: { bg: "var(--success-bg)", fg: "var(--success)" },
  GOOD: { bg: "var(--info-bg)", fg: "var(--info)" },
  NORMAL: { bg: "var(--surface-hover)", fg: "var(--text-secondary)" },
  WARNING: { bg: "var(--warning-bg)", fg: "var(--warning)" },
  CRITICAL: { bg: "var(--error-bg)", fg: "var(--error)" },
  NO_TARGET: { bg: "var(--bg-elevated)", fg: "var(--text-muted)" },
  NO_DATA: { bg: "var(--bg-elevated)", fg: "var(--text-muted)" },
};
const STATUS_LABEL_ID: Record<string, string> = {
  EXCELLENT: "Sangat Baik",
  GOOD: "Baik",
  NORMAL: "Normal",
  WARNING: "Peringatan",
  CRITICAL: "Kritis",
  NO_TARGET: "Tanpa Target",
  NO_DATA: "Tanpa Data",
};
const PERIOD_OPTIONS = [
  { value: "LAST_7_DAYS", label: "7 hari terakhir" },
  { value: "LAST_30_DAYS", label: "30 hari terakhir" },
  { value: "LAST_90_DAYS", label: "90 hari terakhir" },
  { value: "MONTH_TO_DATE", label: "Bulan ini" },
  { value: "QUARTER_TO_DATE", label: "Kuartal ini" },
  { value: "YEAR_TO_DATE", label: "Tahun ini" },
];

export default function DashboardPage() {
  const [summary, setSummary] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const [machineId, setMachineId] = useState<string>("");
  const [periodPreset, setPeriodPreset] = useState("LAST_30_DAYS");
  const [eff, setEff] = useState<any>(null);
  const [effError, setEffError] = useState<string | null>(null);
  const [loadingEff, setLoadingEff] = useState(false);

  useEffect(() => {
    api
      .dashboardSummary()
      .then((s) => {
        setSummary(s);
        if (Array.isArray(s.machines) && s.machines.length > 0) setMachineId((cur) => cur || s.machines[0].id);
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!machineId) return;
    let cancelled = false;
    setLoadingEff(true);
    setEffError(null);
    api
      .dashboardEfficiencySeries(machineId, periodPreset)
      .then((data) => {
        if (!cancelled) setEff(data);
      })
      .catch((e) => {
        if (!cancelled) setEffError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingEff(false);
      });
    return () => {
      cancelled = true;
    };
  }, [machineId, periodPreset]);

  const machines: Array<{ id: string; code: string; name: string }> = summary?.machines ?? [];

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
      <Link href="/machines" style={{ color: "var(--gold-bright)", fontWeight: 600, textDecoration: "none", marginBottom: 24, display: "inline-block" }}>
        Go to Boiler Monitoring &rarr;
      </Link>

      <Section
        title="Efisiensi Boiler Harian"
        subtitle="Nilai BOILER_DIRECT_EFFICIENCY per hari dari mesin perhitungan aplikasi, dibandingkan dengan target/band yang sudah dikonfigurasi di halaman Targets. Tidak ada angka yang dihitung ulang di sisi tampilan -- semuanya diambil langsung dari hasil kalkulasi dan target yang tersimpan."
      >
        {machines.length === 0 ? (
          <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Belum ada mesin terdaftar untuk organisasi ini.</div>
        ) : (
          <>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
              <label style={{ fontSize: 13, color: "var(--text-muted)" }}>
                Mesin:{" "}
                <select
                  value={machineId}
                  onChange={(e) => setMachineId(e.target.value)}
                  style={{ marginLeft: 6, padding: "6px 10px", background: "var(--surface-hover)", color: "inherit", border: "1px solid var(--border)", borderRadius: 6 }}
                >
                  {machines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} -- {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <label style={{ fontSize: 13, color: "var(--text-muted)" }}>
                Periode:{" "}
                <select
                  value={periodPreset}
                  onChange={(e) => setPeriodPreset(e.target.value)}
                  style={{ marginLeft: 6, padding: "6px 10px", background: "var(--surface-hover)", color: "inherit", border: "1px solid var(--border)", borderRadius: 6 }}
                >
                  {PERIOD_OPTIONS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {effError && <div style={{ color: "var(--error)", fontSize: 13, marginBottom: 12 }}>{effError}</div>}
            {loadingEff && <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Memuat data...</div>}

            {eff && !loadingEff && (
              <>
                {!eff.target && (
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 12, background: "var(--bg-elevated)", padding: "8px 12px", borderRadius: 6 }}>
                    Belum ada target yang dikonfigurasi untuk mesin/KPI ini -- status ditampilkan sebagai NO_TARGET secara jujur, bukan ditebak. Atur target di halaman Targets.
                  </div>
                )}
                {eff.target_note && (
                  <div style={{ fontSize: 12, color: "var(--warning)", marginBottom: 12 }}>{eff.target_note}</div>
                )}

                {eff.series.length === 0 ? (
                  <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                    Belum ada hasil kalkulasi (BOILER_DIRECT_EFFICIENCY) untuk mesin dan periode ini. Impor data lalu jalankan kalkulasi pada halaman Measurement Batches.
                  </div>
                ) : (
                  <>
                    <EffSummary eff={eff} />
                    <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 16, marginBottom: 16 }}>
                      <ChartCard title="Tren efisiensi harian (garis)">
                        <LineChart series={eff.series} target={eff.target} />
                      </ChartCard>
                      <ChartCard title="Distribusi status (pie)">
                        <PieChart counts={eff.counts_by_status} />
                      </ChartCard>
                    </div>
                    <ChartCard title="Efisiensi per hari (bar), diberi tanda sesuai status">
                      <BarChart series={eff.series} />
                    </ChartCard>
                    <StatusLegend />
                    <DetailTable series={eff.series} />
                  </>
                )}
              </>
            )}
          </>
        )}
      </Section>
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

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "var(--surface)", borderRadius: 10, padding: 20, boxShadow: "0 1px 3px var(--shadow)" }}>
      <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>{title}</h2>
      {subtitle && <p style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 16, maxWidth: 820 }}>{subtitle}</p>}
      {children}
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "var(--surface-hover)", border: "1px solid var(--border)", borderRadius: 8, padding: 16, marginBottom: 16 }}>
      <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>{title}</div>
      {children}
    </div>
  );
}

function StatusBadge({ value }: { value: string }) {
  const c = STATUS_COLOR[value] ?? { bg: "var(--surface-hover)", fg: "var(--text-muted)" };
  return (
    <span style={{ fontSize: 12, fontWeight: 700, padding: "3px 10px", borderRadius: 999, background: c.bg, color: c.fg }}>
      {STATUS_LABEL_ID[value] ?? value}
    </span>
  );
}

function StatusLegend() {
  const order = ["EXCELLENT", "GOOD", "NORMAL", "WARNING", "CRITICAL", "NO_TARGET", "NO_DATA"];
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
      {order.map((s) => (
        <StatusBadge key={s} value={s} />
      ))}
    </div>
  );
}

function EffSummary({ eff }: { eff: any }) {
  const series = eff.series as Array<{ date: string; value: number; status: string }>;
  const latest = series[series.length - 1];
  const avg = series.reduce((s, p) => s + p.value, 0) / series.length;
  const flagged = series.filter((p) => p.status === "WARNING" || p.status === "CRITICAL").length;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 16 }}>
      <MiniTile label={`Efisiensi terbaru (${latest.date})`} value={`${latest.value.toFixed(1)}%`} status={latest.status} />
      <MiniTile label={`Rata-rata ${series.length} hari`} value={`${avg.toFixed(1)}%`} />
      <MiniTile label="Target" value={eff.target ? `${Number(eff.target.target_value).toFixed(1)}%` : "Belum ada"} />
      <MiniTile label="Hari di luar standar" value={`${flagged} / ${series.length}`} status={flagged > 0 ? "WARNING" : "EXCELLENT"} />
    </div>
  );
}

function MiniTile({ label, value, status }: { label: string; value: any; status?: string }) {
  const c = status ? STATUS_COLOR[status] : null;
  return (
    <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8, padding: 14 }}>
      <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700, color: c ? c.fg : "inherit" }}>{value}</div>
    </div>
  );
}

// ---- Charts: hand-written inline SVG. No charting library exists
// anywhere else in this codebase (checked: no components/ dir, no
// *Chart* file), so this follows the same from-scratch SVG convention
// rather than introducing a new dependency for a single feature.

type SeriesPoint = { date: string; value: number; status: string };

function niceMax(v: number): number {
  return Math.max(10, Math.ceil(v / 10) * 10);
}

function LineChart({ series, target }: { series: SeriesPoint[]; target: any }) {
  const W = 640;
  const H = 220;
  const padL = 36;
  const padR = 12;
  const padT = 12;
  const padB = 28;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const values = series.map((p) => p.value);
  const targetValue = target ? Number(target.target_value) : null;
  const allValues = targetValue !== null ? [...values, targetValue] : values;
  const yMax = niceMax(Math.max(...allValues, 0) * 1.05);
  const yMin = 0;

  const x = (i: number) => padL + (series.length <= 1 ? innerW / 2 : (i / (series.length - 1)) * innerW);
  const y = (v: number) => padT + innerH - ((v - yMin) / (yMax - yMin)) * innerH;

  const path = series.map((p, i) => `${i === 0 ? "M" : "L"} ${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(" ");
  const step = Math.max(1, Math.ceil(series.length / 8));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <g key={f}>
          <line x1={padL} x2={W - padR} y1={padT + innerH * (1 - f)} y2={padT + innerH * (1 - f)} style={{ stroke: "var(--border)", strokeWidth: 1, opacity: 0.4 }} />
          <text x={padL - 6} y={padT + innerH * (1 - f) + 3} textAnchor="end" style={{ fontSize: 9, fill: "var(--text-muted)" }}>
            {Math.round(yMax * f)}
          </text>
        </g>
      ))}
      {targetValue !== null && (
        <>
          <line x1={padL} x2={W - padR} y1={y(targetValue)} y2={y(targetValue)} style={{ stroke: "var(--gold-bright)", strokeWidth: 1.5, strokeDasharray: "5 4" }} />
          <text x={W - padR} y={y(targetValue) - 4} textAnchor="end" style={{ fontSize: 9, fill: "var(--gold-bright)" }}>
            Target {targetValue.toFixed(1)}%
          </text>
        </>
      )}
      <path d={path} fill="none" style={{ stroke: "var(--gold-bright)", strokeWidth: 2 }} />
      {series.map((p, i) => (
        <circle key={p.date} cx={x(i)} cy={y(p.value)} r={3} style={{ fill: (STATUS_COLOR[p.status] ?? STATUS_COLOR.NORMAL).fg }}>
          <title>
            {p.date}: {p.value.toFixed(1)}% ({STATUS_LABEL_ID[p.status] ?? p.status})
          </title>
        </circle>
      ))}
      {series.map((p, i) =>
        i % step === 0 || i === series.length - 1 ? (
          <text key={`l-${p.date}`} x={x(i)} y={H - 8} textAnchor="middle" style={{ fontSize: 9, fill: "var(--text-muted)" }}>
            {p.date.slice(5)}
          </text>
        ) : null
      )}
    </svg>
  );
}

function BarChart({ series }: { series: SeriesPoint[] }) {
  const n = series.length;
  const barW = Math.max(10, Math.min(28, 600 / n));
  const gap = barW * 0.35;
  const padL = 36;
  const padR = 12;
  const padT = 12;
  const padB = 28;
  const innerW = n * (barW + gap);
  const W = padL + innerW + padR;
  const H = 220;
  const innerH = H - padT - padB;

  const yMax = niceMax(Math.max(...series.map((p) => p.value), 0) * 1.05);
  const y = (v: number) => padT + innerH - (v / yMax) * innerH;
  const step = Math.max(1, Math.ceil(n / 10));

  return (
    <div style={{ overflowX: "auto" }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: Math.max(320, W), height: "auto", display: "block" }}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1={padL} x2={W - padR} y1={padT + innerH * (1 - f)} y2={padT + innerH * (1 - f)} style={{ stroke: "var(--border)", strokeWidth: 1, opacity: 0.4 }} />
            <text x={padL - 6} y={padT + innerH * (1 - f) + 3} textAnchor="end" style={{ fontSize: 9, fill: "var(--text-muted)" }}>
              {Math.round(yMax * f)}
            </text>
          </g>
        ))}
        {series.map((p, i) => {
          const bx = padL + i * (barW + gap);
          const by = y(p.value);
          const bh = padT + innerH - by;
          const c = STATUS_COLOR[p.status] ?? STATUS_COLOR.NORMAL;
          return (
            <g key={p.date}>
              <rect x={bx} y={by} width={barW} height={Math.max(0, bh)} style={{ fill: c.fg }} rx={2}>
                <title>
                  {p.date}: {p.value.toFixed(1)}% ({STATUS_LABEL_ID[p.status] ?? p.status})
                </title>
              </rect>
              {i % step === 0 || i === n - 1 ? (
                <text x={bx + barW / 2} y={H - 8} textAnchor="middle" style={{ fontSize: 9, fill: "var(--text-muted)" }}>
                  {p.date.slice(5)}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function PieChart({ counts }: { counts: Record<string, number> }) {
  const order = ["EXCELLENT", "GOOD", "NORMAL", "WARNING", "CRITICAL", "NO_TARGET", "NO_DATA"];
  const entries = order.map((k) => ({ key: k, value: counts[k] ?? 0 })).filter((e) => e.value > 0);
  const total = entries.reduce((s, e) => s + e.value, 0);
  if (total === 0) return <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Tidak ada data.</div>;

  const cx = 90;
  const cy = 90;
  const r = 80;
  let angle = -Math.PI / 2;
  const slices = entries.map((e) => {
    const frac = e.value / total;
    const start = angle;
    const end = angle + frac * Math.PI * 2;
    angle = end;
    const x1 = cx + r * Math.cos(start);
    const y1 = cy + r * Math.sin(start);
    const x2 = cx + r * Math.cos(end);
    const y2 = cy + r * Math.sin(end);
    const largeArc = end - start > Math.PI ? 1 : 0;
    const d = `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
    return { ...e, d };
  });

  return (
    <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
      <svg viewBox="0 0 180 180" style={{ width: 160, height: 160, flexShrink: 0 }}>
        {slices.map((s) => (
          <path key={s.key} d={s.d} style={{ fill: (STATUS_COLOR[s.key] ?? STATUS_COLOR.NORMAL).fg, stroke: "var(--surface-hover)", strokeWidth: 1 }}>
            <title>
              {STATUS_LABEL_ID[s.key] ?? s.key}: {s.value} hari ({((s.value / total) * 100).toFixed(0)}%)
            </title>
          </path>
        ))}
      </svg>
      <div style={{ fontSize: 12 }}>
        {slices.map((s) => (
          <div key={s.key} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: (STATUS_COLOR[s.key] ?? STATUS_COLOR.NORMAL).fg, display: "inline-block" }} />
            <span style={{ color: "var(--text-muted)" }}>
              {STATUS_LABEL_ID[s.key] ?? s.key}: {s.value} hari ({((s.value / total) * 100).toFixed(0)}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function DetailTable({ series }: { series: SeriesPoint[] }) {
  return (
    <div style={{ marginTop: 8, maxHeight: 280, overflowY: "auto", border: "1px solid var(--border)", borderRadius: 8 }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
        <thead style={{ position: "sticky", top: 0, background: "var(--surface-hover)" }}>
          <tr>
            <th style={{ textAlign: "left", padding: "8px 12px" }}>Tanggal</th>
            <th style={{ textAlign: "right", padding: "8px 12px" }}>Efisiensi</th>
            <th style={{ textAlign: "left", padding: "8px 12px" }}>Status</th>
          </tr>
        </thead>
        <tbody>
          {series.map((p) => (
            <tr key={p.date} style={{ borderTop: "1px solid var(--border)" }}>
              <td style={{ padding: "6px 12px" }}>{p.date}</td>
              <td style={{ padding: "6px 12px", textAlign: "right" }}>{p.value.toFixed(1)}%</td>
              <td style={{ padding: "6px 12px" }}>
                <StatusBadge value={p.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
