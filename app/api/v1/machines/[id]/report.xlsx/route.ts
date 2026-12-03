import ExcelJS from "exceljs";
import { db } from "@/lib/server/db";
import { requirePermission, scopeOrgId } from "@/lib/server/auth-helpers";
import { withErrorHandling } from "@/lib/server/http";
import { toDateStr } from "@/lib/server/serializers";
import { getMachineOr404, assertMachineInScope } from "@/lib/server/diagnostics-helpers";

interface MachineLite {
  id: string;
  code: string;
}
interface BatchLite {
  id: string;
  code: string;
  period_date: string | Date;
  status: string;
}
interface ResultLite {
  kpi_code: string;
  status: string;
  value: string | null;
  unit: string | null;
  message: string | null;
}

// Security fix (batch 17): this endpoint streamed a full XLSX of a
// machine's calculation results with no organization check on the
// machine lookup -- see machines/[id]/route.ts's comment for the full
// explanation. Same fix.
export const GET = withErrorHandling(async (req, { params }) => {
  const user = await requirePermission(req, "report.read");
  const orgId = scopeOrgId(user);
  const machineRow = await getMachineOr404(params.id);
  assertMachineInScope(orgId, machineRow);
  const machine: MachineLite = { id: machineRow.id, code: machineRow.code };

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Calculation Results");
  ws.addRow(["Batch Code", "Period Date", "Batch Status", "KPI", "Status", "Value", "Unit", "Message"]);

  const batches = await db.sql<BatchLite>`
    SELECT id, code, period_date, status FROM measurement_batches WHERE machine_id = ${params.id} ORDER BY period_date
  `;
  for (const b of batches) {
    const results = await db.sql<ResultLite>`
      SELECT kpi_code, status, value, unit, message FROM calculation_results WHERE batch_id = ${b.id} AND is_latest = true
    `;
    for (const r of results) {
      ws.addRow([
        b.code,
        toDateStr(b.period_date),
        b.status,
        r.kpi_code,
        r.status,
        r.value !== null ? parseFloat(r.value) : null,
        r.unit,
        r.message,
      ]);
    }
  }

  ws.columns.forEach((col) => {
    let maxLen = 10;
    col.eachCell?.({ includeEmpty: false }, (cell) => {
      const len = cell.value !== null && cell.value !== undefined ? String(cell.value).length : 0;
      if (len > maxLen) maxLen = len;
    });
    col.width = Math.min(maxLen + 2, 40);
  });

  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename=${machine.code}_report.xlsx`,
    },
  });
});
