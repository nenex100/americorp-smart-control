import { Download } from "lucide-react";
import { buttonClass } from "@/components/ui/primitives";

/** Enlaces de descarga XLSX/CSV que conservan los filtros de la vista actual. */
export function ExportButtons({ kind, params = {} }: { kind: "urgentes" | "horas" | "reportes" | "actividades"; params?: Record<string, string | undefined> }) {
  const href = (formato: string) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
    q.set("formato", formato);
    return `/api/exportar/${kind}?${q.toString()}`;
  };
  return (
    <div className="flex gap-2">
      <a href={href("xlsx")} className={buttonClass("secondary", "sm")} download><Download className="size-4" /> Excel</a>
      <a href={href("csv")} className={buttonClass("ghost", "sm")} download>CSV</a>
    </div>
  );
}
