import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { db, newId, nowIso } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth-helpers";
import { ApiError, errorResponse, withErrorHandling } from "@/lib/server/http";
import { TEMPLATE_COLUMNS, COLUMN_TO_PARAM } from "@/lib/server/import-template";
import { validateBatchById, calculateBatchById } from "@/lib/server/batch-operations";

export const POST = withErrorHandling(async (req) => {
  const user = await requirePermission(req, "import.write");
  void user;

  const url = new URL(req.url);
  const calculateAfterImport = url.searchParams.get("calculate_after_import") !== "false";

  const form = await req.formData();
  const file = form.get("file");
  if (!file || typeof file === "string") {
    return errorResponse(400, "INVALID_FILE", "No file uploaded under the 'file' field");
  }

  const arrayBuffer = await file.arrayBuffer();
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(Buffer.from(arrayBuffer) as never);
  } catch {
    return errorResponse(400, "INVALID_FILE", "Could not read the uploaded file as an Excel workbook (.xlsx)");
  }
  const ws = wb.worksheets[0];
  if (!ws || ws.rowCount === 0) {
    return errorResponse(400, "EMPTY_FILE", "No data found in the file");
  }

  const headerRow = ws.getRow(1);
  const header: string[] = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    header[colNumber - 1] = cell.value !== null && cell.value !== undefined ? String(cell.value).trim() : "";
  });

  const missing = TEMPLATE_COLUMNS.filter((c) => !header.includes(c));
  if (missing.length > 0) {
    return errorResponse(400, "MISSING_COLUMNS", `Required columns are missing: ${missing.join(", ")}`);
  }
  const colIdx: Record<string, number> = {};
  for (const c of TEMPLATE_COLUMNS) colIdx[c] = header.indexOf(c) + 1; // 1-based column number

  const createdBatches: { row: number; machine_code: string; batch_id: string; batch_code: string }[] = [];
  const errors: { row: number; error: string }[] = [];

  for (let rowNum = 2; rowNum <= ws.rowCount; rowNum++) {
    const row = ws.getRow(rowNum);
    if (row.cellCount === 0) continue;

    const boilerCodeCell = row.getCell(colIdx["Boiler Code"]).value;
    const boilerCode = boilerCodeCell !== null && boilerCodeCell !== undefined ? String(boilerCodeCell).trim() : null;
    if (!boilerCode) continue;
    if (boilerCode.toUpperCase().startsWith("DEMO DATA")) continue;

    const machineRows = await db.sql<{ id: string }>`SELECT id FROM machines WHERE code = ${boilerCode}`;
    const machine = machineRows[0];
    if (!machine) {
      errors.push({ row: rowNum, error: `Unknown boiler code: ${boilerCode}` });
      continue;
    }

    const dateCell = row.getCell(colIdx["Date"]).value;
    let periodDate: string;
    try {
      if (dateCell instanceof Date) {
        periodDate = dateCell.toISOString().slice(0, 10);
      } else if (typeof dateCell === "string" || typeof dateCell === "number") {
        const d = typeof dateCell === "number" ? new Date(dateCell) : new Date(dateCell);
        if (isNaN(d.getTime())) throw new Error("invalid");
        periodDate = typeof dateCell === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateCell) ? dateCell : d.toISOString().slice(0, 10);
      } else {
        throw new Error("invalid");
      }
    } catch {
      errors.push({ row: rowNum, error: `Could not parse date: ${dateCell}` });
      continue;
    }

    const values: Record<string, number> = {};
    for (const [col, pcode] of Object.entries(COLUMN_TO_PARAM)) {
      const v = row.getCell(colIdx[col]).value;
      if (v !== null && v !== undefined && v !== "") {
        const num = typeof v === "number" ? v : parseFloat(String(v));
        if (!isNaN(num)) values[pcode] = num;
      }
    }

    const code = `IMPORT-${boilerCode}-${periodDate}-${rowNum}`;
    const batchId = newId();
    const now = nowIso();
    await db.sql`
      INSERT INTO measurement_batches (id, machine_id, code, period_date, status, is_demo, created_at, updated_at)
      VALUES (${batchId}, ${machine.id}, ${code}, ${periodDate}, 'DRAFT', false, ${now}, ${now})
    `;

    const machineTypeRows = await db.sql<{ machine_type_id: string }>`SELECT machine_type_id FROM machines WHERE id = ${machine.id}`;
    const pdefRows = await db.sql<{ id: string; code: string }>`
      SELECT id, code FROM parameter_definitions WHERE machine_type_id = ${machineTypeRows[0].machine_type_id}
    `;
    const pdefByCode = new Map(pdefRows.map((p) => [p.code, p.id]));

    for (const [pcode, val] of Object.entries(values)) {
      const pdefId = pdefByCode.get(pcode);
      if (!pdefId) continue;
      await db.sql`
        INSERT INTO measurements (id, batch_id, parameter_definition_id, value_raw, value_normalized, validation_status, created_at, updated_at)
        VALUES (${newId()}, ${batchId}, ${pdefId}, ${val}, ${val}, 'PENDING', ${now}, ${now})
      `;
    }

    try {
      await validateBatchById(batchId);
      if (calculateAfterImport) {
        await calculateBatchById(batchId);
      }
    } catch (e) {
      errors.push({ row: rowNum, error: e instanceof ApiError ? e.message : String(e) });
      continue;
    }
    createdBatches.push({ row: rowNum, machine_code: boilerCode, batch_id: batchId, batch_code: code });
  }

  return NextResponse.json({
    created_batches: createdBatches,
    errors,
    summary: `${createdBatches.length} batch(es) imported, ${errors.length} row(s) with errors`,
  });
});
