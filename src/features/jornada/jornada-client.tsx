"use client";
import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Pause, Play, Siren, Trash2 } from "lucide-react";
import { ActionForm } from "@/components/ui/action-form";
import { Alert, Badge, Button, Card, CardTitle, EmptyState, Field, inputClass, Progress } from "@/components/ui/primitives";
import { ApprovalBadge, PriorityBadge, TaskStatusBadge } from "@/components/ui/status-badges";
import { PhotoCapture } from "@/features/evidence/photo-capture";
import { HOUR_TYPE_LABELS } from "@/config/labels";
import { formatDate, formatHours, formatTime } from "@/lib/format";
import { formatDuration, intervalMs, totalHours } from "@/lib/time";
import type { MyEntry, MyTask } from "@/repositories/jornada";
import { addManualEntry, deleteManualEntry, finishTask, pauseTask, reportProgress, startTask, submitDailyReport } from "./actions";
import type { ActionResult } from "@/types/domain";

interface Props {
  tasks: MyTask[];
  entries: MyEntry[];
  report: { status: string; summary: string | null; pending_items: string | null; missing_materials: string | null; observations: string | null; last_comment: string | null } | null;
  open: { id: string; task_id: string | null; started_at: string } | null;
  progress: { id: string; task_id: string; reported_progress: number; executed_quantity: number | null; note: string | null; created_at: string }[];
  date: string;
  isToday: boolean;
  user: { id: string; name: string };
  site: string;
}

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

/** Nuevo UUID por montaje: los reintentos del mismo formulario son idempotentes en el servidor. */
function useClientId() {
  const [id] = useState(() => crypto.randomUUID());
  return id;
}

export function JornadaClient({ tasks, entries, report, open, progress, date, isToday, user, site }: Props) {
  const editable = !report || report.status === "borrador" || report.status === "observado";
  const now = useNow(Boolean(open));
  const openTask = open ? tasks.find((t) => t.id === open.task_id) : undefined;
  const byTask = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of entries) if (e.task_id) m.set(e.task_id, (m.get(e.task_id) ?? 0) + intervalMs(e, now));
    return m;
  }, [entries, now]);
  const active = tasks.filter((t) => t.status !== "completada");
  const done = tasks.filter((t) => t.status === "completada");

  return (
    <div className="space-y-5">
      {!isToday && <Alert tone="blue">Está viendo la jornada del {formatDate(date)}. <Link className="font-medium underline" href="/jornada">Ir a hoy</Link></Alert>}
      {report?.status === "observado" && <Alert tone="yellow"><b>Reporte observado:</b> {report.last_comment} — corrija y vuelva a enviar.</Alert>}

      {open && (
        <Card className="border-accent bg-blue-50 dark:bg-blue-950/40">
          <p className="text-xs font-semibold uppercase tracking-wide text-accent">En curso</p>
          <p className="mt-1 text-lg font-semibold">{openTask?.title ?? "Actividad"}</p>
          <p className="text-sm text-muted">{openTask?.projects.name} · TAG {openTask?.panels?.tag ?? "—"} · desde {formatTime(open.started_at)}</p>
          <p className="tabular my-3 text-5xl font-bold tracking-tight" aria-live="off">{formatDuration(intervalMs({ started_at: open.started_at, ended_at: null }, now))}</p>
          <div className="flex flex-wrap gap-2">
            <PauseButton />
            {openTask && <FinishForm taskId={openTask.id} />}
          </div>
          {now - Date.parse(open.started_at) > 12 * 3600_000 && (
            <div className="mt-3"><Alert tone="yellow">Este tramo lleva más de 12 h abierto. Si olvidó pausarlo, páuselo y registre la hora real con un registro manual corregido.</Alert></div>
          )}
        </Card>
      )}

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Mis actividades ({active.length})</h2>
        {active.length === 0 ? <EmptyState title="No tiene actividades pendientes" description="Su supervisor o Jefe de Taller le asignará trabajos." /> : (
          <div className="space-y-3">
            {active.map((t) => (
              <TaskCard key={t.id} task={t} running={open?.task_id === t.id} spentMs={byTask.get(t.id) ?? 0} canWork={isToday && editable}
                photoCtx={{ userId: user.id, technician: user.name, projectId: t.project_id, projectName: t.projects.name, panelId: t.panel_id, tag: t.panels?.tag ?? "", taskId: t.id, activity: t.title, site }}
                todaysProgress={progress.filter((p) => p.task_id === t.id)} />
            ))}
          </div>
        )}
        {done.length > 0 && (
          <details className="mt-3">
            <summary className="cursor-pointer text-sm text-muted">Finalizadas ({done.length})</summary>
            <ul className="mt-2 space-y-1 text-sm">{done.map((t) => <li key={t.id} className="flex justify-between rounded-lg border border-border bg-card p-2"><span>{t.title} · {t.panels?.tag ?? "—"}</span><span className="text-xs text-muted">aprob. {t.progress_approved}%</span></li>)}</ul>
          </details>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <EntriesCard entries={entries} tasks={tasks} now={now} editable={editable} />
        {editable && <ManualEntryCard date={date} tasks={tasks} />}
      </div>

      <DailyClose date={date} entries={entries} tasks={tasks} progress={progress} report={report} editable={editable} now={now} />
    </div>
  );
}

function PauseButton() {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <Button variant="secondary" size="lg" disabled={pending} onClick={() => start(async () => { const r = await pauseTask(); setErr(r.ok ? null : r.error); })}>
        <Pause className="size-5" /> {pending ? "Pausando…" : "Pausar"}
      </Button>
      {err && <Alert>{err}</Alert>}
    </>
  );
}

function FinishForm({ taskId }: { taskId: string }) {
  const cid = useClientId();
  return (
    <ActionForm action={finishTask} submitLabel="Finalizar actividad" submitVariant="success" className="flex flex-wrap items-center gap-2"
      confirmMessage="¿Finalizar la actividad? Se registrará avance 100 % (sujeto a aprobación).">
      <input type="hidden" name="task_id" value={taskId} />
      <input type="hidden" name="client_id" value={cid} />
    </ActionForm>
  );
}

function StartForm({ taskId, label }: { taskId: string; label: string }) {
  const cid = useClientId();
  return (
    <ActionForm action={startTask} submitLabel={label} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="task_id" value={taskId} />
      <input type="hidden" name="client_id" value={cid} />
      <select name="hour_type" defaultValue="productiva" className={`${inputClass} h-10 w-40`} aria-label="Tipo de hora">
        {(["productiva", "apoyo", "retrabajo", "espera"] as const).map((h) => <option key={h} value={h}>{HOUR_TYPE_LABELS[h]}</option>)}
      </select>
    </ActionForm>
  );
}

function TaskCard({ task: t, running, spentMs, canWork, photoCtx, todaysProgress }:
  { task: MyTask; running: boolean; spentMs: number; canWork: boolean; photoCtx: Parameters<typeof PhotoCapture>[0]["ctx"]; todaysProgress: Props["progress"] }) {
  const [openPanel, setOpenPanel] = useState<"none" | "avance">("none");
  return (
    <Card className={running ? "ring-2 ring-accent" : undefined}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">{t.title}</p>
          <p className="text-sm text-muted">{t.projects.internal_code} · {t.projects.name} · TAG <b>{t.panels?.tag ?? "—"}</b>{t.production_stages ? ` · ${t.production_stages.name}` : ""}</p>
        </div>
        <div className="flex gap-1"><PriorityBadge p={t.priority} /><TaskStatusBadge s={t.status} /></div>
      </div>
      {t.description && <p className="mt-2 text-sm">{t.description}</p>}
      <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
        <div><p className="text-muted">Estimado</p><p className="tabular font-medium">{formatHours(t.estimated_hours === null ? null : Number(t.estimated_hours))}</p></div>
        <div><p className="text-muted">Hoy</p><p className="tabular font-medium">{formatDuration(spentMs)}</p></div>
        <div><p className="text-muted">Plazo</p><p className="font-medium">{formatDate(t.planned_end)}</p></div>
      </div>
      <div className="mt-2"><Progress value={Number(t.progress_reported)} /><p className="mt-1 text-xs text-muted">Reportado {t.progress_reported}% · Aprobado {t.progress_approved}%</p></div>
      {t.status === "bloqueada" && <div className="mt-2"><Alert tone="yellow">Actividad bloqueada por un urgente abierto. Puede iniciar otra actividad mientras se resuelve.</Alert></div>}
      {canWork && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
          {!running && <StartForm taskId={t.id} label={t.status === "pendiente" ? "Iniciar" : "Reanudar"} />}
          {running && <Badge tone="blue"><Play className="mr-1 size-3" /> En curso</Badge>}
          <Button variant="secondary" size="md" onClick={() => setOpenPanel(openPanel === "avance" ? "none" : "avance")}>Registrar avance</Button>
          <Link href={`/urgentes/nuevo?proyecto=${t.project_id}&tarea=${t.id}${t.panel_id ? `&tablero=${t.panel_id}` : ""}`} className="inline-flex h-10 items-center gap-1 rounded-lg px-3 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950">
            <Siren className="size-4" /> Bloqueo / urgente
          </Link>
          {!running && t.status !== "pendiente" && <FinishForm taskId={t.id} />}
        </div>
      )}
      {canWork && <div className="mt-3"><PhotoCapture ctx={photoCtx} compact /></div>}
      {openPanel === "avance" && <ProgressForm task={t} />}
      {todaysProgress.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-muted">
          {todaysProgress.map((p) => <li key={p.id}>{formatTime(p.created_at)} · {p.reported_progress}%{p.executed_quantity !== null ? ` · ${p.executed_quantity} ${t.unit ?? ""}` : ""}{p.note ? ` · ${p.note}` : ""}</li>)}
        </ul>
      )}
    </Card>
  );
}

function ProgressForm({ task }: { task: MyTask }) {
  const cid = useClientId();
  return (
    <div className="mt-3 rounded-lg border border-border p-3">
      <ActionForm action={reportProgress} submitLabel="Guardar avance">
        {(fe) => (
          <>
            <input type="hidden" name="task_id" value={task.id} />
            <input type="hidden" name="client_id" value={cid} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Avance acumulado (%)" name="progress" required error={fe("progress")}>
                <input id="progress" name="progress" type="number" inputMode="decimal" min={0} max={100} step="1" defaultValue={Number(task.progress_reported)} className={inputClass} required />
              </Field>
              <Field label={`Cantidad ejecutada${task.unit ? ` (${task.unit})` : ""}`} name="quantity" hint={task.planned_quantity ? `Planificado: ${task.planned_quantity}` : undefined}>
                <input id="quantity" name="quantity" type="number" inputMode="decimal" min={0} step="any" className={inputClass} />
              </Field>
            </div>
            <Field label="Observación" name="note"><input id="note" name="note" className={inputClass} /></Field>
          </>
        )}
      </ActionForm>
    </div>
  );
}

function EntriesCard({ entries, tasks, now, editable }: { entries: MyEntry[]; tasks: MyTask[]; now: number; editable: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionResult | null>(null);
  const title = (id: string | null) => tasks.find((t) => t.id === id)?.title ?? (id ? "Actividad" : "Sin actividad");
  const byType = entries.reduce<Record<string, number>>((acc, e) => { acc[e.hour_type] = (acc[e.hour_type] ?? 0) + intervalMs(e, now) / 3_600_000; return acc; }, {});
  return (
    <Card>
      <CardTitle>Registros de horas · Total {formatHours(totalHours(entries, now))}</CardTitle>
      {entries.length === 0 ? <p className="text-sm text-muted">Aún no hay horas registradas en esta fecha.</p> : (
        <ul className="divide-y divide-border text-sm">
          {entries.map((e) => (
            <li key={e.id} className="flex items-center gap-2 py-2">
              <span className="tabular w-24 shrink-0 text-xs">{formatTime(e.started_at)}–{e.ended_at ? formatTime(e.ended_at) : "…"}</span>
              <span className="min-w-0 flex-1 truncate">{title(e.task_id)}</span>
              <Badge>{HOUR_TYPE_LABELS[e.hour_type]}</Badge>
              {e.is_overtime && <Badge tone="orange">H. extra</Badge>}
              <Badge tone={e.source === "manual" ? "yellow" : "blue"}>{e.source === "manual" ? "Manual" : "Tiempo real"}</Badge>
              {editable && e.source === "manual" && (
                <button aria-label="Eliminar registro" disabled={pending} className="text-red-600"
                  onClick={() => confirm("¿Eliminar este registro manual?") && start(async () => setMsg(await deleteManualEntry(e.id)))}>
                  <Trash2 className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {Object.keys(byType).length > 0 && (
        <p className="mt-3 text-xs text-muted">{Object.entries(byType).map(([k, v]) => `${HOUR_TYPE_LABELS[k as keyof typeof HOUR_TYPE_LABELS]}: ${formatHours(v)}`).join(" · ")}</p>
      )}
      {msg && !msg.ok && <Alert>{msg.error}</Alert>}
    </Card>
  );
}

function ManualEntryCard({ date, tasks }: { date: string; tasks: MyTask[] }) {
  const cid = useClientId();
  return (
    <Card>
      <CardTitle>Registro al cierre del día (modalidad B)</CardTitle>
      <p className="mb-3 text-xs text-muted">Para trabajos no registrados en tiempo real. El sistema rechaza periodos superpuestos con otros registros para evitar duplicar horas.</p>
      <ActionForm action={addManualEntry} submitLabel="Agregar horas" resetOnSuccess key={cid}>
        {(fe) => (
          <>
            <input type="hidden" name="client_id" value={cid} />
            <input type="hidden" name="date" value={date} />
            <Field label="Actividad" name="task_id" error={fe("task_id")}>
              <select id="task_id" name="task_id" className={inputClass} defaultValue="">
                <option value="">— Sin actividad (capacitación, orden y limpieza…) —</option>
                {tasks.map((t) => <option key={t.id} value={t.id}>{t.panels?.tag ? `${t.panels.tag} · ` : ""}{t.title}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Inicio" name="start" required error={fe("start")}><input id="start" name="start" type="time" className={inputClass} required /></Field>
              <Field label="Fin" name="end" required error={fe("end")}><input id="end" name="end" type="time" className={inputClass} required /></Field>
              <Field label="Tipo" name="hour_type">
                <select id="hour_type" name="hour_type" className={inputClass} defaultValue="productiva">
                  {Object.entries(HOUR_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_overtime" value="on" /> Hora extra (clasificación adicional, no duplica horas)</label>
            <Field label="Observaciones" name="notes"><input id="notes" name="notes" className={inputClass} /></Field>
          </>
        )}
      </ActionForm>
    </Card>
  );
}

function DailyClose({ date, entries, tasks, progress, report, editable, now }:
  { date: string; entries: MyEntry[]; tasks: MyTask[]; progress: Props["progress"]; report: Props["report"]; editable: boolean; now: number }) {
  const auto = useMemo(() => {
    const lines: string[] = [];
    const ids = [...new Set(entries.map((e) => e.task_id))];
    for (const id of ids) {
      const t = tasks.find((x) => x.id === id);
      const h = entries.filter((e) => e.task_id === id).reduce((a, e) => a + intervalMs(e, now), 0) / 3_600_000;
      const p = progress.filter((x) => x.task_id === id).map((x) => Number(x.reported_progress));
      lines.push(`- ${t ? `${t.panels?.tag ? t.panels.tag + " · " : ""}${t.title}` : "Sin actividad"}: ${h.toFixed(2)} h${p.length ? `, avance ${Math.max(...p)}%` : ""}`);
    }
    return lines.join("\n");
  }, [entries, tasks, progress, now]);

  return (
    <Card>
      <CardTitle action={report && <ApprovalBadge s={report.status as never} />}>Cierre diario</CardTitle>
      {!editable ? (
        <div className="space-y-2 text-sm">
          <p className="whitespace-pre-line">{report?.summary}</p>
          <p className="text-muted">El reporte fue enviado. Ya no puede modificarse salvo que sea observado.</p>
        </div>
      ) : (
        <ActionForm action={submitDailyReport} submitLabel="Enviar reporte para aprobación" confirmMessage="¿Enviar el reporte del día? Después no podrá modificar sus registros.">
          {(fe) => (
            <>
              <input type="hidden" name="date" value={date} />
              <Field label="Resumen de la jornada" name="summary" required error={fe("summary")} hint="Generado automáticamente; revíselo y complételo.">
                <textarea id="summary" name="summary" rows={5} className={`${inputClass} h-auto py-2`} defaultValue={report?.summary ?? auto} key={auto} required />
              </Field>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Pendientes" name="pending"><textarea id="pending" name="pending" rows={2} className={`${inputClass} h-auto py-2`} defaultValue={report?.pending_items ?? ""} /></Field>
                <Field label="Materiales faltantes" name="missing"><textarea id="missing" name="missing" rows={2} className={`${inputClass} h-auto py-2`} defaultValue={report?.missing_materials ?? ""} /></Field>
                <Field label="Observaciones / restricciones" name="observations"><textarea id="observations" name="observations" rows={2} className={`${inputClass} h-auto py-2`} defaultValue={report?.observations ?? ""} /></Field>
              </div>
            </>
          )}
        </ActionForm>
      )}
    </Card>
  );
}

