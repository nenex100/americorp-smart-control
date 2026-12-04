import Link from "next/link";
import { Siren } from "lucide-react";
import { isReadOnly, requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, buttonClass, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { UrgentPriorityBadge, UrgentStatusBadge } from "@/components/ui/status-badges";
import { formatDateTime } from "@/lib/format";
import { requestTime, slaState } from "@/lib/time";
import { URGENT_STATUS_LABELS } from "@/config/labels";
import { cn } from "@/lib/cn";
import { ExportButtons } from "@/components/export-buttons";
import type { UrgentPriority, UrgentStatus } from "@/types/domain";

const CLOSED: UrgentStatus[] = ["cerrado", "rechazado", "confirmado"];

export default async function UrgentsPage({ searchParams }: { searchParams: Promise<{ ver?: string; prioridad?: string; estado?: string }> }) {
  const profile = await requireProfile();
  const sp = await searchParams;
  const ver = sp.ver ?? "abiertos";
  const supabase = await createClient();
  let q = supabase.from("urgent_requests")
    .select("id, code, description, priority, status, blocks_production, created_at, first_response_due, first_response_at, resolution_due, solved_at, assigned_area, committed_date, projects(internal_code), requester:requester_id(full_name), request_categories(name)")
    .order("created_at", { ascending: false }).limit(200);
  if (ver === "abiertos") q = q.not("status", "in", `(${CLOSED.join(",")})`);
  if (ver === "mios") q = q.eq("requester_id", profile.id);
  if (sp.prioridad) q = q.eq("priority", sp.prioridad);
  if (sp.estado) q = q.eq("status", sp.estado);
  const { data } = await q;
  const rows = (data ?? []) as unknown as { id: string; code: string; description: string; priority: UrgentPriority; status: UrgentStatus; blocks_production: boolean; created_at: string; first_response_due: string; first_response_at: string | null; resolution_due: string | null; solved_at: string | null; assigned_area: string | null; committed_date: string | null; projects: { internal_code: string } | null; requester: { full_name: string | null } | null; request_categories: { name: string } }[];
  const now = requestTime();
  const tabs = [["abiertos", "Abiertos"], ["mios", "Mis solicitudes"], ["todos", "Todos"]];

  return (
    <>
      <PageHeader title="Centro de urgentes" subtitle={`${rows.length} requerimiento(s)`}
        actions={<><ExportButtons kind="urgentes" params={{ ver, prioridad: sp.prioridad, estado: sp.estado }} />{!isReadOnly(profile.role) && <Link href="/urgentes/nuevo" className={buttonClass("danger")}><Siren className="size-4" /> Reportar urgente</Link>}</>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {tabs.map(([k, l]) => <Link key={k} href={`?ver=${k}`} className={cn("rounded-full px-3 py-1 text-sm", ver === k ? "bg-accent text-white" : "bg-card text-muted ring-1 ring-border")}>{l}</Link>)}
        <form className="ml-auto flex gap-2">
          <input type="hidden" name="ver" value={ver} />
          <select name="prioridad" defaultValue={sp.prioridad ?? ""} className="h-9 rounded-lg border border-border bg-card px-2 text-sm" aria-label="Prioridad">
            <option value="">Prioridad</option>{["P1", "P2", "P3", "P4"].map((p) => <option key={p}>{p}</option>)}
          </select>
          <select name="estado" defaultValue={sp.estado ?? ""} className="h-9 rounded-lg border border-border bg-card px-2 text-sm" aria-label="Estado">
            <option value="">Estado</option>{Object.entries(URGENT_STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <button className={buttonClass("secondary", "sm")}>Filtrar</button>
        </form>
      </div>
      {rows.length === 0 ? <EmptyState title="Sin requerimientos" description="No hay urgentes con estos filtros." /> : (
        <div className="space-y-2">
          {rows.map((u) => {
            const s = slaState(u.first_response_due, u.first_response_at, now);
            return (
              <Link key={u.id} href={`/urgentes/${u.id}`}>
                <Card className={cn("flex flex-col gap-2 p-3 hover:shadow-md sm:flex-row sm:items-center", u.priority === "P1" && !CLOSED.includes(u.status) && "border-l-4 border-l-red-600")}>
                  <div className="flex flex-wrap items-center gap-2 sm:w-64 sm:shrink-0">
                    <span className="font-mono text-xs font-semibold">{u.code}</span>
                    <UrgentPriorityBadge p={u.priority} />
                    {u.blocks_production && <Badge tone="red">Bloquea</Badge>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{u.description}</p>
                    <p className="text-xs text-muted">{u.request_categories.name} · {u.projects?.internal_code ?? "Taller general"} · {u.requester?.full_name} · {formatDateTime(u.created_at)}{u.assigned_area ? ` · Resp.: ${u.assigned_area}` : ""}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {s === "vencido" && <Badge tone="red">Respuesta vencida</Badge>}
                    {s === "por_vencer" && <Badge tone="orange">Por vencer</Badge>}
                    <UrgentStatusBadge s={u.status} />
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
