import { NextResponse, type NextRequest } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buildExport, EXPORT_KINDS, EXPORT_ROLES, type ExportKind } from "@/repositories/exports";
import { exportFileName, toCSV } from "@/services/export/table";
import { toXLSX } from "@/services/export/xlsx";
import { limaDateISO } from "@/lib/format";

export const dynamic = "force-dynamic";

/** GET /api/exportar/{urgentes|horas|reportes|actividades}?formato=xlsx|csv&<filtros>
 * Usa la sesión del usuario: RLS limita las filas. Cada exportación queda en auditoría. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ tipo: string }> }) {
  const { tipo } = await params;
  if (!(EXPORT_KINDS as readonly string[]).includes(tipo)) return NextResponse.json({ error: "Tipo de exportación no válido" }, { status: 404 });
  const kind = tipo as ExportKind;
  const profile = await getCurrentProfile();
  if (!profile || profile.status !== "activo" || !profile.role) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!EXPORT_ROLES[kind].includes(profile.role)) return NextResponse.json({ error: "Su rol no puede usar esta exportación" }, { status: 403 });

  const q = request.nextUrl.searchParams;
  const format = q.get("formato") === "csv" ? "csv" : "xlsx";
  const supabase = await createClient();
  const now = new Date();
  try {
    const table = await buildExport(kind, q, supabase, profile, now);
    const filters = Object.fromEntries([...q.entries()].filter(([k]) => k !== "formato"));
    await supabase.rpc("log_export", { p_kind: kind, p_format: format, p_rows: table.rows.length, p_filters: filters });
    const name = exportFileName(kind, limaDateISO(now), format);
    const headers = {
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    };
    if (format === "csv") return new NextResponse(toCSV(table), { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" } });
    const buf = await toXLSX(table);
    return new NextResponse(new Uint8Array(buf), { headers: { ...headers, "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } });
  } catch (e) {
    console.error("export", kind, e);
    return NextResponse.json({ error: "No se pudo generar la exportación" }, { status: 500 });
  }
}
