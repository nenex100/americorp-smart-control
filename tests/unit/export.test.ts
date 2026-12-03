import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { buildTable, exportFileName, toCSV } from "@/services/export/table";
import { toXLSX } from "@/services/export/xlsx";
import { taskStatusSchema } from "@/validations/projects";

type Row = { code: string; desc: string; hours: number | null; blocks: boolean };
const rows: Row[] = [
  { code: "URG-2026-0001", desc: 'Faltan terminales "6 mm²", urgente', hours: 1.5, blocks: true },
  { code: "URG-2026-0002", desc: "=HYPERLINK(\"x\")", hours: null, blocks: false },
];
const table = buildTable("Urgentes", ["Generado: hoy"], [
  { header: "Código", value: (r: Row) => r.code },
  { header: "Descripción", value: (r: Row) => r.desc },
  { header: "Horas", value: (r: Row) => r.hours, numFmt: "0.00" },
  { header: "Bloquea", value: (r: Row) => r.blocks },
], rows);

describe("exportación CSV", () => {
  const csv = toCSV(table);
  it("incluye BOM UTF-8 y encabezados", () => {
    expect(csv.startsWith("﻿Código,Descripción,Horas,Bloquea\r\n")).toBe(true);
  });
  it("escapa comillas y comas", () => {
    expect(csv).toContain('"Faltan terminales ""6 mm²"", urgente"');
  });
  it("neutraliza fórmulas y deja vacíos los nulos", () => {
    expect(csv).toContain(`"'=HYPERLINK(""x"")",,No`);
  });
  it("convierte booleanos a Sí/No", () => {
    expect(csv).toContain(",1.5,Sí\r\n");
  });
});

describe("exportación XLSX", () => {
  it("genera un libro legible con encabezado y filas", async () => {
    const buf = await toXLSX(table);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.getWorksheet("Urgentes")!;
    expect(String(ws.getCell("A1").value)).toContain("AMERICORP GROUP S.A.C.");
    // título, 1 línea meta, vacía, encabezado → datos desde la fila 5
    expect(ws.getCell("A4").value).toBe("Código");
    expect(ws.getCell("A5").value).toBe("URG-2026-0001");
    expect(ws.getCell("C5").value).toBe(1.5);
    expect(ws.getCell("C6").value).toBeNull();
    expect(ws.getCell("D5").value).toBe("Sí");
  });
});

describe("nombre de archivo", () => {
  it("es seguro y lleva fecha", () => {
    expect(exportFileName("Horas hombre/ñ", "2026-12-03", "xlsx")).toBe("americorp_horas-hombre-n_2026-12-03.xlsx");
  });
});

describe("cambio de estado (Kanban)", () => {
  const id = "40000000-0000-4000-8000-000000000002";
  it("rechaza 'en_progreso' (lo inicia el trabajador)", () => {
    expect(taskStatusSchema.safeParse({ task_id: id, status: "en_progreso" }).success).toBe(false);
  });
  it("exige causa para bloquear", () => {
    expect(taskStatusSchema.safeParse({ task_id: id, status: "bloqueada" }).success).toBe(false);
    expect(taskStatusSchema.safeParse({ task_id: id, status: "bloqueada", cause: "Falta de planos" }).success).toBe(true);
  });
  it("acepta otros estados sin causa", () => {
    expect(taskStatusSchema.safeParse({ task_id: id, status: "completada" }).success).toBe(true);
  });
});
