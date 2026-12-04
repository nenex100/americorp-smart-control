import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { listEvidence } from "@/repositories/evidence";
import { Card, CardTitle, DemoBadge, PageHeader, Progress } from "@/components/ui/primitives";
import { ProjectStatusBadge, TaskStatusBadge } from "@/components/ui/status-badges";
import { EvidenceGallery } from "@/components/evidence-gallery";
import { formatDate, formatHours, formatPercent, orNotIndicated } from "@/lib/format";
import { weightedProgress } from "@/lib/metrics";
import type { ProjectStatus, Task } from "@/types/domain";

const SPEC: [string, string][] = [
  ["serial_number", "N.º de serie"], ["power_voltage", "Tensión de fuerza"], ["control_voltage", "Tensión de control"],
  ["rated_current", "Corriente nominal"], ["frequency", "Frecuencia"], ["power_rating", "Potencia"],
  ["operating_altitude", "Altitud de operación"], ["dimensions", "Dimensiones"], ["enclosure_material", "Material del gabinete"],
  ["ip_rating", "Grado IP"], ["nema_rating", "NEMA"], ["ral_color", "Color RAL"], ["enclosure_brand", "Marca del gabinete"],
  ["manufacturer", "Fabricante"], ["fabrication_mode", "Modalidad de fabricación"], ["main_equipment", "Equipos principales"],
];

export default async function PanelDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireProfile(["jefe", "supervisor", "gerencia"]);
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("panels").select("*, projects(id, name, internal_code, clients(name)), panel_types(name), responsible:responsible_id(full_name)").eq("id", id).maybeSingle();
  if (!data) notFound();
  const p = data as Record<string, unknown> & { id: string; tag: string; internal_code: string; status: ProjectStatus; is_blocked: boolean; is_demo: boolean; planned_hours: number | null; due_date: string | null; description: string | null;
    projects: { id: string; name: string; internal_code: string; clients: { name: string } | null }; panel_types: { name: string } | null; responsible: { full_name: string | null } | null };
  const [{ data: tasksData }, { data: hoursData }, evidence] = await Promise.all([
    supabase.from("tasks").select("id, title, status, weight, progress_reported, progress_approved, production_stages(name), responsible:responsible_id(full_name)").eq("panel_id", id).order("stage_id"),
    supabase.from("v_time_entries").select("hours, report_status, task_id, tasks!inner(panel_id)").eq("tasks.panel_id", id),
    listEvidence({ panel_id: id }),
  ]);
  const tasks = (tasksData ?? []) as unknown as (Task & { production_stages: { name: string } | null; responsible: { full_name: string | null } | null })[];
  const prog = weightedProgress(tasks.map((t) => ({ weight: t.weight, progress: Number(t.progress_approved) })));
  const realHours = (hoursData ?? []).filter((h) => h.report_status === "aprobado").reduce((a, h) => a + Number(h.hours), 0);

  return (
    <>
      <PageHeader title={`Tablero ${p.tag}`} subtitle={`${p.internal_code} · ${p.projects.internal_code} ${p.projects.name} · ${p.projects.clients?.name ?? "Cliente NO INDICADO"}`}
        actions={<><DemoBadge show={p.is_demo} /><ProjectStatusBadge s={p.status} blocked={p.is_blocked} /><Link className="text-sm text-accent" href={`/proyectos/${p.projects.id}?tab=tableros`}>← Proyecto</Link></>} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardTitle>Ficha técnica</CardTitle>
          <dl className="grid gap-x-6 text-sm sm:grid-cols-2">
            <Row k="Tipo de tablero" v={p.panel_types?.name} />
            <Row k="Responsable" v={p.responsible?.full_name} />
            {SPEC.map(([k, l]) => <Row key={k} k={l} v={p[k] as string | null} />)}
          </dl>
          <p className="mt-3 text-sm"><span className="font-medium">Descripción: </span>{orNotIndicated(p.description)}</p>
        </Card>
        <Card>
          <CardTitle>Control</CardTitle>
          <p className="text-xs text-muted">Avance físico aprobado (ponderado)</p>
          <p className="tabular text-3xl font-semibold">{formatPercent(prog.value)}</p>
          <Progress value={prog.value ?? 0} tone="green" />
          <dl className="mt-4 text-sm">
            <Row k="HH planificadas" v={p.planned_hours !== null ? formatHours(Number(p.planned_hours)) : null} />
            <Row k="HH reales aprobadas" v={formatHours(realHours)} />
            <Row k="Fecha de entrega" v={formatDate(p.due_date)} />
          </dl>
          <p className="mt-3 text-xs text-muted">Código QR, expediente FAT, materiales y costos: Fases 3–4.</p>
        </Card>
      </div>
      <Card className="mt-4">
        <CardTitle>Actividades ({tasks.length})</CardTitle>
        <ul className="divide-y divide-border text-sm">
          {tasks.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="min-w-0 flex-1"><b>{t.title}</b> <span className="text-xs text-muted">{t.production_stages?.name}</span></span>
              <span className="text-xs text-muted">{t.responsible?.full_name}</span>
              <span className="tabular text-xs">{formatPercent(Number(t.progress_approved), 0)} aprob.</span>
              <TaskStatusBadge s={t.status} />
            </li>
          ))}
        </ul>
      </Card>
      <div className="mt-4"><h2 className="mb-2 text-sm font-semibold uppercase text-muted">Evidencias</h2><EvidenceGallery items={evidence} /></div>
    </>
  );
}

function Row({ k, v }: { k: string; v: string | null | undefined }) {
  return <div className="flex justify-between gap-3 border-b border-border py-1.5"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{orNotIndicated(v)}</dd></div>;
}
