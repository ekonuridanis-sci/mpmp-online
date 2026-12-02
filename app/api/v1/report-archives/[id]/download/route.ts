import ExcelJS from "exceljs";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { ApiError, withErrorHandling } from "@/lib/server/http";
import { assertReportArchiveInScope, getReportArchiveOr404, type ReportContent } from "@/lib/server/reporting-helpers";

// Renders the STORED content snapshot (never re-queries live data) into a
// real downloadable file, generated fresh on every request -- there is no
// persistent file storage anywhere in this ported platform (same
// constraint already documented for asset_documents), so nothing is
// written to disk; the bytes are built and streamed directly. PDF is not
// supported (no PDF-rendering library in this ported platform) -- see the
// migration file's disclosed deviation #1.
function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "report.read");
  const row = await getReportArchiveOr404(params.id);
  assertReportArchiveInScope(scopeOrgId(user), row);
  if (row.status !== "COMPLETED") {
    throw new ApiError(400, "NOT_AVAILABLE", `Report is not available for download (status=${row.status}).`);
  }

  const { searchParams } = new URL(req.url);
  const format = (searchParams.get("format") ?? "XLSX").toUpperCase();
  const content = row.content as ReportContent;
  const baseName = `${row.report_type}_${row.period_start}_to_${row.period_end}`.replace(/[^A-Za-z0-9_.-]/g, "");

  if (format === "CSV") {
    const lines: string[] = ["Summary"];
    for (const [k, v] of Object.entries(content.summary ?? {})) lines.push(`${csvEscape(k)},${csvEscape(v)}`);
    lines.push("");
    const headers = content.rows?.length ? Object.keys(content.rows[0]) : [];
    if (headers.length) {
      lines.push(headers.map(csvEscape).join(","));
      for (const r of content.rows) lines.push(headers.map((h) => csvEscape((r as Record<string, unknown>)[h])).join(","));
    }
    return new Response(lines.join("\n"), {
      status: 200,
      headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="${baseName}.csv"` },
    });
  }

  if (format === "XLSX") {
    const wb = new ExcelJS.Workbook();
    const summarySheet = wb.addWorksheet("Summary");
    summarySheet.addRow(["Metric", "Value"]);
    for (const [k, v] of Object.entries(content.summary ?? {})) summarySheet.addRow([k, v]);
    summarySheet.getColumn(1).width = 28;
    summarySheet.getColumn(2).width = 20;

    const detailSheet = wb.addWorksheet("Detail");
    const headers = content.rows?.length ? Object.keys(content.rows[0]) : [];
    if (headers.length) {
      detailSheet.addRow(headers);
      for (const r of content.rows) detailSheet.addRow(headers.map((h) => (r as Record<string, unknown>)[h] ?? null));
      detailSheet.columns.forEach((col, i) => {
        let maxLen = (headers[i] ?? "").length;
        col.eachCell?.({ includeEmpty: false }, (cell) => {
          const len = cell.value !== null && cell.value !== undefined ? String(cell.value).length : 0;
          if (len > maxLen) maxLen = len;
        });
        col.width = Math.min(maxLen + 2, 40);
      });
    }

    const buf = await wb.xlsx.writeBuffer();
    return new Response(buf as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${baseName}.xlsx"`,
      },
    });
  }

  throw new ApiError(400, "INVALID_FORMAT", "format must be XLSX or CSV (PDF is not supported by this ported platform)");
});
