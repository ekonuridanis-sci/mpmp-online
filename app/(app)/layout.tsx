"use client";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { api, getToken, clearToken } from "@/lib/api";

const NAV = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/machines", label: "Machines (Boiler Monitoring)" },
  { href: "/energy", label: "Energy Dashboard" },
  { href: "/emissions", label: "Emission Dashboard" },
  { href: "/alerts", label: "Alerts" },
  { href: "/maintenance", label: "Maintenance" },
  { href: "/work-orders", label: "Work Orders" },
  { href: "/data-import", label: "Data Import" },
  { href: "/reports", label: "Reports" },
];

function NavLink({ href, label, pathname }: { href: string; label: string; pathname: string | null }) {
  const active = !!pathname?.startsWith(href);
  return (
    <Link
      href={href}
      className={`mpmp-navlink${active ? " mpmp-navlink-active" : ""}`}
      style={{
        display: "block",
        padding: "10px 12px",
        borderRadius: 6,
        marginBottom: 4,
        color: active ? "var(--gold-bright)" : "var(--text-secondary)",
        background: active ? "var(--surface-active)" : "transparent",
        borderLeft: active ? "2px solid var(--gold)" : "2px solid transparent",
        textDecoration: "none",
        fontSize: 14,
      }}
    >
      {label}
    </Link>
  );
}

function NavSection({ title, items, pathname }: { title: string; items: { href: string; label: string }[]; pathname: string | null }) {
  if (items.length === 0) return null;
  return (
    <div style={{ marginTop: 20, paddingTop: 16, borderTop: "1px solid var(--border)" }}>
      <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: 1, color: "var(--text-muted)", padding: "0 12px 8px" }}>
        {title}
      </div>
      {items.map((n) => (
        <NavLink key={n.href} href={n.href} label={n.label} pathname={pathname} />
      ))}
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<any>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    api
      .me()
      .then(setUser)
      .catch(() => {
        clearToken();
        router.replace("/login");
      })
      .finally(() => setChecked(true));
  }, [router]);

  if (!checked)
    return (
      <div style={{ padding: 40, background: "var(--bg)", color: "var(--text-primary)", minHeight: "100vh" }}>
        Loading...
      </div>
    );

  const perms: string[] = user?.permissions ?? [];
  const isSuperAdmin = !!user?.roles?.includes("SUPER_ADMIN");
  const hasPerm = (code: string) => isSuperAdmin || perms.includes(code);
  const visibleAdminNav = [
    { href: "/users", label: "Users", show: hasPerm("user.read") },
    { href: "/organizations", label: "Organizations", show: hasPerm("organization.read") },
    { href: "/settings", label: "Settings & API", show: hasPerm("settings.read") || hasPerm("security.api.manage") },
    { href: "/account-security", label: "My Account Security", show: true },
    { href: "/audit-logs", label: "Audit Trail", show: hasPerm("audit.read") },
  ].filter((n) => n.show);
  const visibleRefNav = [
    { href: "/sites", label: "Sites", show: hasPerm("site.read") },
    { href: "/areas", label: "Areas", show: hasPerm("area.read") },
    { href: "/assets", label: "Assets", show: hasPerm("asset.read") },
    { href: "/fuel", label: "Fuel Catalogue", show: hasPerm("fuel.read") },
    { href: "/emission-factors", label: "Emission Factors", show: hasPerm("fuel.read") },
    { href: "/spare-parts", label: "Spare Parts", show: hasPerm("maintenance.read") },
    { href: "/technicians", label: "Technicians", show: hasPerm("maintenance.read") },
    { href: "/data-sources", label: "Data Sources & Tags", show: hasPerm("integration.read") },
  ].filter((n) => n.show);
  const visibleConditionNav = [
    { href: "/alert-rules", label: "Alert Rules", show: hasPerm("alert.read") },
    { href: "/condition-rules", label: "Condition Rules", show: hasPerm("condition.view") },
    { href: "/failure-events", label: "Failure Events", show: hasPerm("condition.view") },
    { href: "/maintenance-recommendations", label: "Recommendations", show: hasPerm("condition.view") },
    { href: "/manual-overrides", label: "Manual Overrides", show: hasPerm("condition.view") },
    { href: "/diagnostics", label: "Diagnostics", show: hasPerm("diagnostic.read") },
    { href: "/alert-suppressions", label: "Alert Suppressions", show: hasPerm("suppression.read") },
    { href: "/notification-rules", label: "Notification Rules", show: hasPerm("notification_rule.read") },
  ].filter((n) => n.show);
  const visibleReportingNav = [
    { href: "/report-definitions", label: "Report Definitions", show: hasPerm("report.read") },
    { href: "/generated-reports", label: "Generated Reports", show: hasPerm("report.read") },
    { href: "/report-schedules", label: "Report Schedules", show: hasPerm("report.schedule") },
  ].filter((n) => n.show);
  const visibleAnalyticsNav = [
    { href: "/analytics", label: "Analytics", show: hasPerm("analytics.view") },
    { href: "/opportunity-rules", label: "Opportunity Rules", show: hasPerm("analytics.view") },
    { href: "/opportunities", label: "Opportunities", show: hasPerm("analytics.view") },
    { href: "/what-if", label: "What-If", show: hasPerm("analytics.view") },
  ].filter((n) => n.show);
  // Targets & KPI Performance Status (batch 9) -- no new permission exists
  // to gate on (deviation: reuses machine.read/machine.write per the
  // migration header), so both entries are gated on machine.read, same as
  // every other machine-scoped dashboard route.
  const visibleTargetsNav = [
    { href: "/targets", label: "Targets", show: hasPerm("machine.read") },
    { href: "/baselines", label: "Baselines", show: hasPerm("machine.read") },
  ].filter((n) => n.show);
  const visibleHistorianNav = [
    { href: "/historian", label: "Historian", show: hasPerm("historian.view") },
    { href: "/data-quality", label: "Data Quality", show: hasPerm("historian.view") },
  ].filter((n) => n.show);
  const visibleCommandCenterNav = [
    { href: "/command-center", label: "Overview & Health", show: hasPerm("command_center.view") },
    { href: "/command-center/issues", label: "Operational Issues", show: hasPerm("command_center.view") },
    { href: "/decision-cases", label: "Decision Cases", show: hasPerm("command_center.view") },
    { href: "/command-center/insights", label: "Insights & Knowledge Base", show: hasPerm("command_center.view") },
    { href: "/command-center/escalations", label: "Escalations", show: hasPerm("command_center.view") },
    { href: "/command-center/notifications", label: "Notifications", show: true },
  ].filter((n) => n.show);

  return (
    <div style={{ display: "flex", minHeight: "100vh", fontFamily: "system-ui, sans-serif", background: "var(--bg)" }}>
      <aside
        style={{
          width: 240,
          flexShrink: 0,
          background: "var(--bg-elevated)",
          color: "var(--text-primary)",
          borderRight: "1px solid var(--border)",
          display: "flex",
          flexDirection: "column",
          position: "sticky",
          top: 0,
          height: "100vh",
        }}
      >
        <div
          className="mpmp-logo-glow"
          style={{
            fontWeight: 700,
            fontSize: 18,
            padding: "20px 20px 16px",
            color: "var(--gold-bright)",
            letterSpacing: 1,
            flexShrink: 0,
          }}
        >
          MPMP
        </div>
        <nav style={{ flex: 1, overflowY: "auto", padding: "0 20px" }}>
          {NAV.map((n) => (
            <NavLink key={n.href} href={n.href} label={n.label} pathname={pathname} />
          ))}
          <NavSection title="Reference Data" items={visibleRefNav} pathname={pathname} />
          <NavSection title="Condition Monitoring" items={visibleConditionNav} pathname={pathname} />
          <NavSection title="Reporting" items={visibleReportingNav} pathname={pathname} />
          <NavSection title="Analytics" items={visibleAnalyticsNav} pathname={pathname} />
          <NavSection title="Targets & KPI" items={visibleTargetsNav} pathname={pathname} />
          <NavSection title="Historian & Data Quality" items={visibleHistorianNav} pathname={pathname} />
          <NavSection title="Command Center" items={visibleCommandCenterNav} pathname={pathname} />
          <NavSection title="Administration" items={visibleAdminNav} pathname={pathname} />
          <div style={{ height: 12 }} />
        </nav>
        {user && (
          <div
            style={{
              flexShrink: 0,
              padding: "16px 20px",
              borderTop: "1px solid var(--border)",
              fontSize: 12,
              color: "var(--text-muted)",
            }}
          >
            <div style={{ color: "var(--text-secondary)", fontWeight: 600 }}>{user.full_name}</div>
            <div>{user.roles?.join(", ")}</div>
            <button
              className="mpmp-signout"
              onClick={() => {
                // batch 15: actually revoke the session server-side, not
                // just forget the token client-side. Best-effort -- a
                // failed revoke (e.g. token already expired) should
                // never block the user from leaving the app.
                api.logout().catch(() => {});
                clearToken();
                router.push("/login");
              }}
              style={{
                marginTop: 8,
                background: "none",
                border: "1px solid var(--border-strong)",
                color: "var(--text-secondary)",
                padding: "4px 10px",
                borderRadius: 4,
                cursor: "pointer",
              }}
            >
              Sign out
            </button>
          </div>
        )}
      </aside>
      <main style={{ flex: 1, padding: 32, background: "var(--bg)", color: "var(--text-primary)", minHeight: "100vh" }}>
        {children}
      </main>
    </div>
  );
}
