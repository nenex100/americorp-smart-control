import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { listEvidence } from "@/repositories/evidence";
import { Card, CardTitle, PageHeader } from "@/components/ui/primitives";
import { UrgentPriorityBadge } from "@/components/ui/status-badges";
import { EvidenceGallery } from "@/components/evidence-gallery";
import { HoursByTypeChart, ProgressByProjectChart } from "@/features/dashboard/charts";
import { formatDate, formatHours, formatPercent, formatTime, limaDateISO } from "@/lib/format";
import { weightedProgress } from "@/lib/metrics";
import { HOUR_TYPE_LABELS } from "@/config/labels";
import { cn } from "@/lib/cn";
import type { HourType, ProjectStatus, UrgentPriority } from "@/types/domain";

/** Inicio de la semana operativa (lunes) en Lima. */
function weekStart(): string {
  const today = limaDateISO();
  const d = new Date(`${today}T12:00:00-05:00`);
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

export default async function DashboardPage() {
  const profile = await requireProfile(["jefe", "supervisor", "gerencia"]);
  const supabase = await createClient();
  const from = weekStart();
  const today = limaDateISO();
  const closed = "(finalizado,despachado)";

  const [projects, panels, urgents, pendingReports, hours, running, upcoming, photos] = await Promise.all([
    supabase.from("projects").select("id, internal_code, name, status, is_blocked, contract_due_date, planned_progress, tasks(weight, progress_approved)").not("status", "in", closed),
    supabase.from("panels").select("id, status, is_blocked").not("status", "in", closed),
    supabase.from("urgent_requests").select("id, code, description, priority, status, first_response_due, first_response_at, created_at").not("status", "in", "(cerrado,rechazado,confirmado)").order("priority").order("created_at"),
    supabase.from("daily_reports").select("id", { count: "exact", head: true }).in("status", profile.role === "supervisor" ? ["enviado", "corregido"] : ["enviado", "corregido", "en_revision"]).neq("user_id", profile.id),
    supabase.from("v_time_entries").select("hours, hour_type, report_status, is_overtime").gte("report_date", from).lte("report_date", today),
    supabase.from("time_entries").select("started_at, user:user_id(full_name), tasks(title, panels(tag))").is("ended_at", null),
    supabase.from("panels").select("id, tag, due_date, projects(internal_code)").not("status", "in", closed).gte("due_date", today).order("due_date").limit(6),
    listEvidence({}, 8),
  ]);

  type Pj = { id: string; internal_code: string; name: string; status: ProjectStatus; is_blocked: boolean; contract_due_date: string | null; planned_progress: number; tasks: { weight: number | null; progress_approved: number }[] };
  const P = (projects.data ?? []) as Pj[];
  const late = P.filter((p) => p.contract_due_date && p.contract_due_date < today);
  const pn = panels.data ?? [];
  const U = (urgents.data ?? []) as { id: string; code: string; description: string; priority: UrgentPriority; status: string; first_response_due: string; first_response_at: string | null; created_at: string }[];
  const H = (hours.data ?? []) as { hours: number; hour_type: HourType; report_status: string; is_overtime: boolean }[];
  const approvedH = H.filter((h) => h.report_status === "aprobado");
  const sum = (a: typeof H) => a.reduce((s, h) => s + Number(h.hours), 0);
  const byType = Object.entries(approvedH.reduce<Record<string, number>>((acc, h) => { acc[h.hour_type] = (acc[h.hour_type] ?? 0) + Number(h.hours); return acc; }, {}))
    .map(([k, v]) => ({ tipo: HOUR_TYPE_LABELS[k as HourType], horas: Math.round(v * 100) / 100 })).sort((a, b) => b.horas - a.horas);
  const productive = approvedH.filter((h) => h.hour_type === "productiva");
  const lost = approvedH.filter((h) => h.hour_type === "espera");
  const rework = approvedH.filter((h) => h.hour_type === "retrabajo");
  const progressData = P.map((p) => ({ proyecto: p.internal_code, planificado: Number(p.planned_progress), aprobado: weightedProgress(p.tasks.map((t) => ({ weight: t.weight, progress: Number(t.progress_approved) }))).value }));
  const runningRows = (running.data ?? []) as unknown as { started_at: string; user: { full_name: string | null } | null; tasks: { title: string; panels: { tag: string } | null } | null }[];
  const overdue = U.filter((u) => !u.first_response_at && u.first_response_due < new Date().toISOString());

  const kpis: { label: string; value: string | number; href?: string; tone?: "red" | "orange" | "green" }[] = [
    { label: "Proyectos activos", value: P.length, href: "/proyectos" },
    { label: "Proyectos retrasados", value: late.length, href: "/proyectos", tone: late.length ? "red" : undefined },
    { label: "Tableros activos", value: pn.length, href: "/tableros" },
    { label: "Tableros bloqueados", value: pn.filter((x) => x.is_blocked).length, tone: pn.some((x) => x.is_blocked) ? "orange" : undefined },
    { label: "Urgentes abiertos", value: U.length, href: "/urgentes" },
    { label: "Urgentes críticos (P1)", value: U.filter((u) => u.priority === "P1").length, href: "/urgentes?prioridad=P1", tone: U.some((u) => u.priority === "P1") ? "red" : undefined },
    { label: "Respuesta vencida", value: overdue.length, href: "/urgentes", tone: overdue.length ? "red" : undefined },
    { label: "Reportes por revisar", value: pendingReports.count ?? 0, href: "/aprobaciones" },
    { label: "HH registradas (semana)", value: formatHours(sum(H)) },
    { label: "HH aprobadas (semana)", value: formatHours(sum(approvedH)) },
    { label: "HH productivas aprob.", value: approvedH.length ? formatPercent((sum(productive) / sum(approvedH)) * 100) : "N/D" },
    { label: "HH espera / retrabajo", value: `${formatHours(sum(lost))} / ${formatHours(sum(rework))}` },
  ];

  return (
    <>
      <PageHeader title={profile.role === "jefe" ? "Dashboard general" : profile.role === "gerencia" ? "Dashboard gerencial" : "Dashboard operativo"}
        subtitle={`Semana del ${formatDate(from)} al ${formatDate(today)} · Indicadores oficiales con información aprobada`} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {kpis.map((k) => {
          const inner = (
            <Card className={cn("h-full p-3", k.href && "hover:shadow-md")}>
              <p className="text-xs text-muted">{k.label}</p>
              <p className={cn("tabular mt-1 text-2xl font-semibold", k.tone === "red" && "text-red-600", k.tone === "orange" && "text-orange-600")}>{k.value}</p>
            </Card>
          );
          return k.href ? <Link key={k.label} href={k.href}>{inner}</Link> : <div key={k.label}>{inner}</div>;
        })}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card><CardTitle>Avance por proyecto: planificado vs aprobado</CardTitle><ProgressByProjectChart data={progressData} /></Card>
        <Card><CardTitle>Distribución de horas aprobadas (semana)</CardTitle><HoursByTypeChart data={byType} /></Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardTitle>Actividades en ejecución ({runningRows.length})</CardTitle>
          {runningRows.length === 0 ? <p className="text-sm text-muted">Nadie tiene actividades iniciadas.</p> : (
            <ul className="space-y-2 text-sm">{runningRows.map((r, i) => (
              <li key={i} className="flex justify-between gap-2"><span><b>{r.user?.full_name}</b> · {r.tasks?.panels?.tag ?? ""} {r.tasks?.title}</span><span className="text-xs text-muted">desde {formatTime(r.started_at)}</span></li>
            ))}</ul>
          )}
          <p className="mt-3 text-xs text-muted">Basado en registros de actividad iniciados por el trabajador; no es seguimiento permanente.</p>
        </Card>
        <Card>
          <CardTitle action={<Link className="text-xs text-accent" href="/urgentes">Ver todos</Link>}>Urgentes abiertos</CardTitle>
          <ul className="space-y-2 text-sm">{U.slice(0, 6).map((u) => (
            <li key={u.id}><Link href={`/urgentes/${u.id}`} className="flex items-center gap-2"><UrgentPriorityBadge p={u.priority} /><span className="font-mono text-xs">{u.code}</span><span className="truncate">{u.description}</span></Link></li>
          ))}{U.length === 0 && <li className="text-muted">Sin urgentes abiertos.</li>}</ul>
        </Card>
        <Card>
          <CardTitle>Próximas entregas</CardTitle>
          <ul className="space-y-2 text-sm">{((upcoming.data ?? []) as unknown as { id: string; tag: string; due_date: string; projects: { internal_code: string } }[]).map((p) => (
            <li key={p.id} className="flex justify-between"><Link className="text-accent" href={`/tableros/${p.id}`}>{p.projects.internal_code} · {p.tag}</Link><span>{formatDate(p.due_date)}</span></li>
          ))}{!upcoming.data?.length && <li className="text-muted">Sin entregas programadas.</li>}</ul>
        </Card>
      </div>

      <div className="mt-4">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Últimas fotografías</h2>
        <EvidenceGallery items={photos} />
      </div>
    </>
  );
}
