import Link from "next/link";
import { notFound } from "next/navigation";
import { isReadOnly, requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { listActiveUsers, listStages } from "@/repositories/projects";
import { listEvidence } from "@/repositories/evidence";
import { Card, CardTitle, DemoBadge, EmptyState, PageHeader, Progress } from "@/components/ui/primitives";
import { PriorityBadge, ProjectStatusBadge, TaskStatusBadge, UrgentPriorityBadge, UrgentStatusBadge } from "@/components/ui/status-badges";
import { EvidenceGallery } from "@/components/evidence-gallery";
import { MemberForm, PanelForm, ProjectStatusForm, TaskForm } from "@/features/projects/forms";
import { TaskKanban } from "@/features/projects/kanban";
import { ExportButtons } from "@/components/export-buttons";
import { formatDate, formatHours, formatPercent, limaDateISO, orNotIndicated } from "@/lib/format";
import { deviationPoints, weightedProgress } from "@/lib/metrics";
import { ROLE_LABELS } from "@/config/labels";
import { cn } from "@/lib/cn";
import type { Project, Task } from "@/types/domain";

const TABS = [
  ["resumen", "Resumen"], ["tableros", "Tableros"], ["actividades", "Actividades"], ["personal", "Personal"],
  ["horas", "Horas-hombre"], ["urgentes", "Urgentes"], ["fotos", "Fotografías"],
] as const;

export default async function ProjectDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; vista?: string }> }) {
  const profile = await requireProfile(["jefe", "supervisor", "gerencia"]);
  const { id } = await params;
  const { tab = "resumen", vista = "kanban" } = await searchParams;
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("*, clients(name), supervisor:supervisor_id(full_name)").eq("id", id).maybeSingle();
  if (!project) notFound();
  const p = project as Project & { clients: { name: string } | null; supervisor: { full_name: string | null } | null };
  const [{ data: panels }, { data: tasksData }] = await Promise.all([
    supabase.from("panels").select("id, tag, internal_code, status, is_blocked, due_date, planned_hours, is_demo").eq("project_id", id).order("tag"),
    supabase.from("tasks").select("*, panels(tag), production_stages(name), responsible:responsible_id(full_name)").eq("project_id", id).order("created_at"),
  ]);
  const tasks = (tasksData ?? []) as (Task & { panels: { tag: string } | null; production_stages: { name: string } | null; responsible: { full_name: string | null } | null })[];
  const approved = weightedProgress(tasks.map((t) => ({ weight: t.weight, progress: Number(t.progress_approved) })));
  const reported = weightedProgress(tasks.map((t) => ({ weight: t.weight, progress: Number(t.progress_reported) })));

  return (
    <>
      <PageHeader title={p.name} subtitle={`${p.internal_code}${p.sap_code ? ` · SAP ${p.sap_code}` : ""} · ${p.clients?.name ?? "Cliente NO INDICADO"}`}
        actions={<><DemoBadge show={p.is_demo} /><ProjectStatusBadge s={p.status} blocked={p.is_blocked} /><PriorityBadge p={p.priority} /></>} />
      <nav className="mb-5 flex gap-1 overflow-x-auto border-b border-border" aria-label="Secciones del proyecto">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`?tab=${k}`} className={cn("whitespace-nowrap border-b-2 px-3 py-2 text-sm", tab === k ? "border-accent font-medium text-accent" : "border-transparent text-muted hover:text-foreground")}>{l}</Link>
        ))}
      </nav>

      {tab === "resumen" && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardTitle>Avance</CardTitle>
            <div className="grid gap-4 sm:grid-cols-3">
              <Stat label="Planificado" value={formatPercent(Number(p.planned_progress))} />
              <Stat label="Reportado" value={formatPercent(reported.value)} />
              <Stat label="Aprobado (oficial)" value={formatPercent(approved.value)} />
            </div>
            <div className="mt-3"><Progress value={approved.value ?? 0} tone="green" /></div>
            <p className="mt-2 text-sm text-muted">Desviación: {(() => { const d = deviationPoints(approved.value, Number(p.planned_progress)); return d === null ? "N/D" : `${d > 0 ? "+" : ""}${d} p.p.`; })()}
              {approved.weightSum > 0 && Math.abs(approved.weightSum - 100) > 0.01 && <span className="ml-2 text-amber-600">· Ponderaciones suman {approved.weightSum}% (se normalizan)</span>}
              {approved.value === null && tasks.length > 0 && <span className="ml-2 text-amber-600">· Asigne ponderaciones a las actividades para calcular el avance</span>}
            </p>
            <dl className="mt-5 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              <Def k="Supervisor" v={p.supervisor?.full_name} /><Def k="Orden de compra" v={p.purchase_order} />
              <Def k="Inicio" v={formatDate(p.start_date)} /><Def k="Entrega contractual" v={formatDate(p.contract_due_date)} />
              <Def k="HH presupuestadas" v={p.budgeted_hours !== null ? formatHours(Number(p.budgeted_hours)) : null} />
              <Def k="Tableros" v={`${panels?.length ?? 0} registrados / ${p.planned_panel_count ?? "—"} previstos`} />
              <Def k="Bloqueo" v={p.is_blocked ? p.blocked_reason : "No"} />
            </dl>
            {p.scope && <p className="mt-4 whitespace-pre-line text-sm"><span className="font-medium">Alcance: </span>{p.scope}</p>}
          </Card>
          {profile.role === "jefe" && (
            <Card><CardTitle>Estado del proyecto</CardTitle>
              <ProjectStatusForm projectId={p.id} status={p.status} blocked={p.is_blocked} reason={p.blocked_reason} planned={Number(p.planned_progress)} />
            </Card>
          )}
        </div>
      )}

      {tab === "tableros" && <PanelsTab projectId={id} isJefe={profile.role === "jefe"} panels={panels ?? []} tasks={tasks} />}

      {tab === "actividades" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {[["kanban", "Kanban"], ["lista", "Lista"]].map(([k, l]) => <Link key={k} href={`?tab=actividades&vista=${k}`} className={cn("rounded-full px-3 py-1 text-sm", vista === k ? "bg-accent text-white" : "bg-card text-muted ring-1 ring-border")}>{l}</Link>)}
            <div className="ml-auto"><ExportButtons kind="actividades" params={{ proyecto: id }} /></div>
          </div>
          {vista === "kanban" ? <KanbanLoader projectId={id} tasks={tasks} readOnly={isReadOnly(profile.role)} /> : (
          <Card className="overflow-x-auto p-0">
              {tasks.length === 0 ? <div className="p-4"><EmptyState title="Sin actividades" /></div> : (
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase text-muted dark:bg-slate-900"><tr>
                    <th className="p-3">Actividad</th><th className="p-3">TAG</th><th className="p-3">Responsable</th><th className="p-3">Plazo</th>
                    <th className="p-3">Pond.</th><th className="p-3">Rep. / Aprob.</th><th className="p-3">Estado</th></tr></thead>
                  <tbody className="divide-y divide-border">
                    {tasks.map((t) => (
                      <tr key={t.id}>
                        <td className="p-3"><p className="font-medium">{t.title}</p><p className="text-xs text-muted">{t.production_stages?.name ?? ""}</p></td>
                        <td className="p-3">{t.panels?.tag ?? "—"}</td>
                        <td className="p-3">{t.responsible?.full_name ?? "—"}</td>
                        <td className="p-3 text-xs">{formatDate(t.planned_start)} – {formatDate(t.planned_end)}</td>
                        <td className="tabular p-3">{t.weight ?? "—"}</td>
                        <td className="tabular p-3">{formatPercent(Number(t.progress_reported), 0)} / <b>{formatPercent(Number(t.progress_approved), 0)}</b></td>
                        <td className="p-3"><TaskStatusBadge s={t.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          )}
          {!isReadOnly(profile.role) && <Card><CardTitle>Nueva actividad</CardTitle><TaskFormLoader projectId={id} panels={panels ?? []} /></Card>}
        </div>
      )}

      {tab === "personal" && <PeopleTab projectId={id} readOnly={isReadOnly(profile.role)} />}
      {tab === "horas" && <HoursTab projectId={id} budget={p.budgeted_hours} />}
      {tab === "urgentes" && <UrgentsTab projectId={id} />}
      {tab === "fotos" && <EvidenceGallery items={await listEvidence({ project_id: id })} />}
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div><p className="text-xs text-muted">{label}</p><p className="tabular text-2xl font-semibold">{value}</p></div>;
}
function Def({ k, v }: { k: string; v: string | null | undefined }) {
  return <div className="flex justify-between gap-2 border-b border-border py-1"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{orNotIndicated(v)}</dd></div>;
}

async function TaskFormLoader({ projectId, panels }: { projectId: string; panels: { id: string; tag: string }[] }) {
  const [users, stages] = await Promise.all([listActiveUsers(["tecnico", "practicante", "supervisor"]), listStages()]);
  return <TaskForm projectId={projectId} panels={panels} stages={stages} users={users} />;
}

async function PanelsTab({ projectId, isJefe, panels, tasks }: { projectId: string; isJefe: boolean; panels: { id: string; tag: string; internal_code: string; status: Project["status"]; is_blocked: boolean; due_date: string | null; planned_hours: number | null; is_demo: boolean }[]; tasks: Task[] }) {
  const supabase = await createClient();
  const [{ data: types }, users] = isJefe ? await Promise.all([supabase.from("panel_types").select("id, name").order("name"), listActiveUsers()]) : [{ data: [] }, []];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {panels.length === 0 && <EmptyState title="Sin tableros registrados" />}
        {panels.map((pn) => {
          const prog = weightedProgress(tasks.filter((t) => t.panel_id === pn.id).map((t) => ({ weight: t.weight, progress: Number(t.progress_approved) })));
          return (
            <Link key={pn.id} href={`/tableros/${pn.id}`}>
              <Card className="hover:shadow-md">
                <div className="flex items-center justify-between"><p className="font-semibold">{pn.tag}</p><DemoBadge show={pn.is_demo} /></div>
                <p className="font-mono text-xs text-muted">{pn.internal_code}</p>
                <div className="my-2"><ProjectStatusBadge s={pn.status} blocked={pn.is_blocked} /></div>
                <Progress value={prog.value ?? 0} tone="green" />
                <p className="mt-1 text-xs text-muted">Avance aprobado {formatPercent(prog.value)} · Entrega {formatDate(pn.due_date)}</p>
              </Card>
            </Link>
          );
        })}
      </div>
      {isJefe && <Card><CardTitle>Nuevo tablero</CardTitle><PanelForm projectId={projectId} types={types ?? []} users={users} /></Card>}
    </div>
  );
}

async function PeopleTab({ projectId, readOnly }: { projectId: string; readOnly: boolean }) {
  const supabase = await createClient();
  const [{ data }, users] = await Promise.all([
    supabase.from("project_members").select("user_id, added_at, profiles(full_name, email, role, specialty)").eq("project_id", projectId),
    listActiveUsers(),
  ]);
  const members = (data ?? []) as unknown as { user_id: string; profiles: { full_name: string | null; email: string; role: keyof typeof ROLE_LABELS | null; specialty: string | null } }[];
  return (
    <Card>
      <CardTitle>Personal asignado ({members.length})</CardTitle>
      <ul className="mb-4 divide-y divide-border">
        {members.map((m) => (
          <li key={m.user_id} className="flex justify-between py-2 text-sm">
            <span>{m.profiles.full_name ?? m.profiles.email}</span>
            <span className="text-muted">{m.profiles.role ? ROLE_LABELS[m.profiles.role] : ""} · {m.profiles.specialty ?? ""}</span>
          </li>
        ))}
      </ul>
      {!readOnly && <MemberForm projectId={projectId} users={users.filter((u) => !members.some((m) => m.user_id === u.id))} />}
    </Card>
  );
}

async function HoursTab({ projectId, budget }: { projectId: string; budget: number | null }) {
  const supabase = await createClient();
  const { data } = await supabase.from("v_time_entries").select("hours, hour_type, report_status, is_overtime").eq("project_id", projectId);
  const rows = (data ?? []) as { hours: number; hour_type: string; report_status: string; is_overtime: boolean }[];
  const sum = (f: (r: typeof rows[number]) => boolean) => rows.filter(f).reduce((a, r) => a + Number(r.hours), 0);
  return (
    <Card>
      <CardTitle action={<ExportButtons kind="horas" params={{ proyecto: projectId }} />}>Horas-hombre del proyecto</CardTitle>
      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Presupuestadas" value={budget !== null ? formatHours(Number(budget)) : "N/D"} />
        <Stat label="Registradas" value={formatHours(sum(() => true))} />
        <Stat label="Aprobadas" value={formatHours(sum((r) => r.report_status === "aprobado"))} />
        <Stat label="Horas extra (aprob.)" value={formatHours(sum((r) => r.is_overtime && r.report_status === "aprobado"))} />
      </div>
      <p className="mt-3 text-xs text-muted">Solo se incluyen registros que usted tiene permiso de ver. Los indicadores oficiales usan horas aprobadas.</p>
    </Card>
  );
}

async function UrgentsTab({ projectId }: { projectId: string }) {
  const supabase = await createClient();
  const { data } = await supabase.from("urgent_requests").select("id, code, description, priority, status, created_at").eq("project_id", projectId).order("created_at", { ascending: false });
  if (!data?.length) return <EmptyState title="Sin urgentes en este proyecto" />;
  return (
    <Card className="p-0"><ul className="divide-y divide-border">
      {data.map((u) => (
        <li key={u.id}><Link href={`/urgentes/${u.id}`} className="flex flex-wrap items-center gap-2 p-3 hover:bg-slate-50 dark:hover:bg-slate-900">
          <span className="font-mono text-xs">{u.code}</span><UrgentPriorityBadge p={u.priority} /><UrgentStatusBadge s={u.status} />
          <span className="min-w-0 flex-1 truncate text-sm">{u.description}</span><span className="text-xs text-muted">{formatDate(u.created_at)}</span>
        </Link></li>
      ))}
    </ul></Card>
  );
}

async function KanbanLoader({ projectId, tasks, readOnly }: { readOnly: boolean; projectId: string; tasks: (Task & { panels: { tag: string } | null; production_stages: { name: string } | null; responsible: { full_name: string | null } | null })[] }) {
  const supabase = await createClient();
  const [{ data: running }, { data: cats }] = await Promise.all([
    supabase.from("time_entries").select("task_id").eq("project_id", projectId).is("ended_at", null),
    supabase.from("request_categories").select("name").order("sort_order"),
  ]);
  const runningIds = new Set((running ?? []).map((r) => r.task_id as string));
  return (
    <TaskKanban projectId={projectId} readOnly={readOnly} today={limaDateISO()} causes={(cats ?? []).map((c) => c.name as string)}
      tasks={tasks.map((t) => ({
        id: t.id, title: t.title, status: t.status, tag: t.panels?.tag ?? null, stage: t.production_stages?.name ?? null,
        responsible: t.responsible?.full_name ?? null, planned_end: t.planned_end, progress_reported: Number(t.progress_reported),
        progress_approved: Number(t.progress_approved), running: runningIds.has(t.id),
      }))} />
  );
}
