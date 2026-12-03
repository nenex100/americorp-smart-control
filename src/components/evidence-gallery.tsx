import { Badge, EmptyState } from "@/components/ui/primitives";
import { formatDateTime } from "@/lib/format";
import type { EvidenceRow } from "@/repositories/evidence";

export function EvidenceGallery({ items }: { items: EvidenceRow[] }) {
  if (!items.length) return <EmptyState title="Sin fotografías" description="Las evidencias registradas desde Mi jornada aparecerán aquí." />;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {items.map((e) => (
        <figure key={e.id} className="overflow-hidden rounded-lg border border-border bg-card">
          {e.url ? (
            <a href={e.url} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element -- URL firmada temporal de Storage privado */}
              <img src={e.url} alt={e.caption ?? "Evidencia"} className="aspect-[4/3] w-full object-cover" loading="lazy" />
            </a>
          ) : <div className="grid aspect-[4/3] place-items-center text-xs text-muted">No disponible</div>}
          <figcaption className="space-y-0.5 p-2 text-xs">
            <p className="font-medium">{e.panels?.tag ?? "—"} · {e.tasks?.title ?? "General"}</p>
            <p className="text-muted">{e.profiles?.full_name ?? "—"} · {formatDateTime(e.received_at)}</p>
            <Badge tone={e.capture_mode === "camara" ? "green" : "yellow"}>{e.capture_mode === "camara" ? "Cámara" : "Importada"}</Badge>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
