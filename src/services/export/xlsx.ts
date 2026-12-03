import ExcelJS from "exceljs";
import type { ExportTable } from "./table";

const BRAND = "FF0B3B7B";

/** Genera un XLSX con encabezado de la empresa, filtros aplicados y la tabla con autofiltro. */
export async function toXLSX(t: ExportTable): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "AMERICORP SMART CONTROL";
  wb.created = new Date();
  const ws = wb.addWorksheet(t.title.slice(0, 31));
  ws.addRow([`AMERICORP GROUP S.A.C. · ${t.title}`]).font = { bold: true, size: 14, color: { argb: BRAND } };
  for (const m of t.meta) ws.addRow([m]).font = { italic: true, size: 9, color: { argb: "FF555555" } };
  ws.addRow([]);
  const headerRow = ws.addRow(t.headers);
  headerRow.eachCell((c) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND } };
    c.alignment = { vertical: "middle", wrapText: true };
  });
  for (const r of t.rows) ws.addRow(r.map((v) => (v === undefined ? null : typeof v === "boolean" ? (v ? "Sí" : "No") : v)));
  t.headers.forEach((h, i) => {
    const col = ws.getColumn(i + 1);
    col.width = t.widths[i] ?? Math.min(40, Math.max(10, h.length + 2));
    if (t.numFmts[i]) col.numFmt = t.numFmts[i]!;
  });
  const hr = headerRow.number;
  ws.views = [{ state: "frozen", ySplit: hr }];
  if (t.rows.length) ws.autoFilter = { from: { row: hr, column: 1 }, to: { row: hr + t.rows.length, column: t.headers.length } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}
