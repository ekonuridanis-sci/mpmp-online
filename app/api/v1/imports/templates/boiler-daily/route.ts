import ExcelJS from "exceljs";
import { requirePermission } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { TEMPLATE_COLUMNS } from "@/lib/server/import-template";

export const GET = withErrorHandling(async (req) => {
  await requirePermission(req, "import.read");

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Boiler Daily");
  ws.addRow(TEMPLATE_COLUMNS);
  ws.addRow(["2026-12-01", "BOILER-DEMO", 8, 1, 8650, 20, 60, 10, 80, 1]);
  ws.addRow(["DEMO DATA -- replace before uploading", "", "", "", "", "", "", "", "", ""]);

  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": "attachment; filename=boiler_daily_template.xlsx",
    },
  });
});
