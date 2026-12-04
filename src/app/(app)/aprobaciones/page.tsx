import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { ApprovalBadge } from "@/components/ui/status-badges";
import { DecisionBar } from "@/features/approvals/decision-bar";
import { formatDate, formatHours, formatTime } from "@/lib/format";
import { HOUR_TYPE_LABELS } from "@/config/labels";
import { cn } from "@/lib/cn";
import { ExportButtons } from "@/components/export-buttons";
import { limaDateISO } from "@/lib/format";
import type { ApprovalStatus, HourType } from "@/types/domain";

export default async function ApprovalsPage({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const profile = await requireProfile(["jefe", "supervisor", "gerencia"]);
  const { ver = "pendientes" } = await searchParams;
  const supabase = await createClient();
  const today = limaDateISO();
  const monthAgo = limaDateISO(new Date(Date.parse(`${today}T12:00:00-05:00`) - 30 * 86_400_000));
  const pendingStatuses = profile.role === "supervisor" ? ["enviado", "corregido"] : ["enviado", "corregido", "en_revision"];
  let q = supabase.from("daily_reports")
    .select("id, report_date, status, summary, pending_items, missing_materials, observations, last_comment, submitted_at, user:user_id(full_name, role), supervisor:supervisor_id(full_name)")
    .neq("user_id", profile.id).order("report_date", { ascending: false }).limit(100);
  q = ver === "pendientes" ? q.in("status", pendingStatuses) : q.neq("status", "borrador");
  const { data } = await q;
  const reports = (data ?? []) as unknown as { id: string; report_date: string; status: ApprovalStatus; summary: string | null; pending_items: string | null; missing_materials: string | null; observations: string | null; last_comment: string | null; user: { full_name: string | null; role: string } | null; supervisor: { full_name: string | null } | null }[];
  const ids = reports.map((r) => r.id);
  const [{ data: entries }, { data: progress }] = ids.length ? await Promise.all([
    supabase.from("v_time_entries").select("daily_report_id, started_at, ended_at, hours, hour_type, is_overtime, source, tasks(title, panels(tag))").in("daily_report_id", ids).order("started_at"),
    supabase.from("progress_records").select("daily_report_id, reported_progress, executed_quantity, note, tasks(title)").in("daily_report_id", ids),
  ]) : [{ data: [] }, { data: [] }];
  type E = { daily_report_id: string; started_at: string; ended_at: string | null; hours: number; hour_type: HourType; is_overtime: boolean; source: string; tasks: { title: string; panels: { tag: string } | null } | null };
  type P = { daily_report_id: string; reported_progress: number; executed_quantity: number | null; note: string | null; tasks: { title: string } | null };
  const E = (entries ?? []) as unknown as E[];
  const P = (progress ?? []) as unknown as P[];

  return (
    <>
      <PageHeader title="Revisión y aprobación de reportes" subtitle={profile.role === "gerencia" ? "Consulta de reportes diarios (solo lectura)." : profile.role === "supervisor" ? "Revisión intermedia: valide u observe. El Jefe de Taller emite la aprobación definitiva." : "Aprobación definitiva. Los indicadores oficiales usan solo información aprobada."} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {[["pendientes", "Pendientes"], ["todos", "Historial"]].map(([k, l]) => <Link key={k} href={`?ver=${k}`} className={cn("rounded-full px-3 py-1 text-sm", ver === k ? "bg-accent text-white" : "bg-card text-muted ring-1 ring-border")}>{l}</Link>)}
        <div className="ml-auto flex flex-wrap items-center gap-2 text-xs text-muted">
          <span>Reportes (últimos 31 días):</span><ExportButtons kind="reportes" params={{ desde: monthAgo, hasta: today }} />
          <span>Horas aprobadas:</span><ExportButtons kind="horas" params={{ desde: monthAgo, hasta: today, estado: "aprobado" }} />
        </div>
      </div>
      {ver === "pendientes" && reports.length > 0 && profile.role !== "gerencia" && <DecisionBar role={profile.role as "jefe" | "supervisor"} />}
      {reports.length === 0 ? <EmptyState title="No hay reportes por revisar" /> : (
        <div className="space-y-3">
          {reports.map((r) => {
            const es = E.filter((e) => e.daily_report_id === r.id);
            const total = es.reduce((a, e) => a + Number(e.hours), 0);
            return (
              <Card key={r.id}>
                <div className="flex flex-wrap items-center gap-3">
                  {ver === "pendientes" && <input type="checkbox" name="report_ids" value={r.id} form="approvals-form" className="size-5" aria-label={`Seleccionar reporte de ${r.user?.full_name}`} />}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{r.user?.full_name} <span className="text-sm font-normal text-muted">· {r.user?.role} · {formatDate(r.report_date)}</span></p>
                    {r.supervisor?.full_name && <p className="text-xs text-muted">Revisado por {r.supervisor.full_name}</p>}
                  </div>
                  <span className="tabular text-sm font-semibold">{formatHours(total)}</span>
                  <ApprovalBadge s={r.status} />
                </div>
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm text-accent">Ver detalle ({es.length} registros de horas)</summary>
                  <div className="mt-2 grid gap-4 lg:grid-cols-2">
                    <div>
                      <p className="text-xs font-semibold uppercase text-muted">Horas</p>
                      <ul className="text-sm">{es.map((e, i) => (
                        <li key={i} className="flex gap-2 border-b border-border py-1">
                          <span className="tabular w-24 text-xs">{formatTime(e.started_at)}–{formatTime(e.ended_at)}</span>
                          <span className="flex-1 truncate">{e.tasks ? `${e.tasks.panels?.tag ?? ""} ${e.tasks.title}` : "Sin actividad"}</span>
                          <span className="text-xs">{HOUR_TYPE_LABELS[e.hour_type]}{e.is_overtime ? " · HE" : ""}{e.source === "manual" ? " · manual" : ""}</span>
                          <span className="tabular w-14 text-right text-xs">{Number(e.hours).toFixed(2)} h</span>
                        </li>))}</ul>
                    </div>
                    <div className="space-y-2 text-sm">
                      <p className="text-xs font-semibold uppercase text-muted">Avances reportados</p>
                      <ul>{P.filter((p) => p.daily_report_id === r.id).map((p, i) => <li key={i}>{p.tasks?.title}: <b>{p.reported_progress}%</b>{p.executed_quantity !== null ? ` · cant. ${p.executed_quantity}` : ""}{p.note ? ` · ${p.note}` : ""}</li>)}</ul>
                      <p className="whitespace-pre-line"><b>Resumen:</b> {r.summary}</p>
                      {r.pending_items && <p><b>Pendientes:</b> {r.pending_items}</p>}
                      {r.missing_materials && <p><b>Materiales faltantes:</b> {r.missing_materials}</p>}
                      {r.observations && <p><b>Observaciones:</b> {r.observations}</p>}
                      {r.last_comment && <p className="text-muted"><b>Último comentario:</b> {r.last_comment}</p>}
                    </div>
                  </div>
                </details>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
