/** Tabla exportable neutra (sin dependencias de Supabase ni de ExcelJS) para poder probarla. */
export type Cell = string | number | boolean | null | undefined;
export interface ExportColumn<T> {
  header: string;
  value: (row: T) => Cell;
  /** Ancho sugerido en caracteres para XLSX. */
  width?: number;
  /** Formato numérico de Excel, p. ej. "0.00". */
  numFmt?: string;
}
export interface ExportTable {
  title: string;
  /** Líneas descriptivas (filtros, fecha de generación, usuario). */
  meta: string[];
  headers: string[];
  widths: (number | undefined)[];
  numFmts: (string | undefined)[];
  rows: Cell[][];
}

export function buildTable<T>(title: string, meta: string[], columns: ExportColumn<T>[], data: T[]): ExportTable {
  return {
    title,
    meta,
    headers: columns.map((c) => c.header),
    widths: columns.map((c) => c.width),
    numFmts: columns.map((c) => c.numFmt),
    rows: data.map((r) => columns.map((c) => c.value(r))),
  };
}

function csvCell(v: Cell): string {
  if (v === null || v === undefined) return "";
  let s = typeof v === "boolean" ? (v ? "Sí" : "No") : String(v);
  // Evita inyección de fórmulas al abrir el CSV en Excel.
  if (/^[=+\-@\t\r]/.test(s) && typeof v === "string") s = `'${s}`;
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV UTF-8 con BOM (Excel lo abre con tildes correctas), separador coma y punto decimal. */
export function toCSV(t: ExportTable): string {
  const lines = [t.headers, ...t.rows].map((r) => r.map(csvCell).join(","));
  return "﻿" + lines.join("\r\n") + "\r\n";
}

/** Nombre de archivo seguro: americorp_<tipo>_<AAAA-MM-DD>.<ext> */
export function exportFileName(kind: string, dateISO: string, ext: "xlsx" | "csv"): string {
  const safe = kind.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9-]+/g, "-").toLowerCase();
  return `americorp_${safe}_${dateISO}.${ext}`;
}
