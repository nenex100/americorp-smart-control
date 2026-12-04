"use client";
import { useOptimistic, useState, useTransition } from "react";
import { Alert, Button, inputClass } from "@/components/ui/primitives";
import { TASK_STATUS_LABELS } from "@/config/labels";
import { formatDate, formatPercent } from "@/lib/format";
import { cn } from "@/lib/cn";
import { setTaskStatus } from "./actions";
import type { TaskStatus } from "@/types/domain";

export interface KanbanTask {
  id: string;
  title: string;
  status: TaskStatus;
  tag: string | null;
  stage: string | null;
  responsible: string | null;
  planned_end: string | null;
  progress_reported: number;
  progress_approved: number;
  running: boolean;
}

const COLUMNS: TaskStatus[] = ["pendiente", "en_progreso", "pausada", "bloqueada", "completada", "cancelada"];
const HEAD: Record<TaskStatus, string> = {
  pendiente: "border-t-slate-400", en_progreso: "border-t-blue-600", pausada: "border-t-amber-500",
  bloqueada: "border-t-red-600", completada: "border-t-emerald-600", cancelada: "border-t-slate-300",
};
/** Destinos que el Jefe/Supervisor puede elegir ("En progreso" lo inicia el trabajador). */
const TARGETS = COLUMNS.filter((s) => s !== "en_progreso");

export function TaskKanban({ projectId, tasks, causes, today, readOnly = false }: { projectId: string; tasks: KanbanTask[]; causes: string[]; today: string; readOnly?: boolean }) {
  const [optimistic, move] = useOptimistic(tasks, (state, m: { id: string; to: TaskStatus }) => state.map((t) => (t.id === m.id ? { ...t, status: m.to } : t)));
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [blocking, setBlocking] = useState<KanbanTask | null>(null);
  const [cause, setCause] = useState("");
  const [detail, setDetail] = useState("");
  const [dragOver, setDragOver] = useState<TaskStatus | null>(null);

  function request(t: KanbanTask, to: TaskStatus) {
    setError(null);
    if (t.status === to) return;
    if (to === "en_progreso") { setError("«En progreso» lo inicia el trabajador desde Mi jornada (así se registran sus horas)."); return; }
    if (t.running) { setError(`«${t.title}» tiene un tramo de tiempo en curso; el trabajador debe pausarla primero.`); return; }
    if (to === "bloqueada") { setBlocking(t); setCause(""); setDetail(""); return; }
    commit(t, to);
  }

  function commit(t: KanbanTask, to: TaskStatus, c?: string) {
    start(async () => {
      move({ id: t.id, to });
      const r = await setTaskStatus({ task_id: t.id, status: to, cause: c }, projectId);
      if (!r.ok) setError(r.fieldErrors?.cause?.[0] ?? r.error);
    });
  }

  return (
    <div>
      <p className="mb-2 text-xs text-muted">{readOnly ? "Vista de consulta (solo lectura). " : "Arrastre una tarjeta o use «Mover a». "} «Completada» no cambia el avance aprobado: el indicador oficial depende de la aprobación de reportes.</p>
      {error && <div className="mb-3"><Alert>{error}</Alert></div>}
      {blocking && (
        <div className="mb-3 rounded-lg border border-red-300 bg-red-50 p-3 dark:bg-red-950" role="dialog" aria-label="Causa del bloqueo">
          <p className="mb-2 text-sm font-medium">Bloquear «{blocking.title}»: indique la causa (se registra como restricción de producción)</p>
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
            <select className={inputClass} value={cause} onChange={(e) => setCause(e.target.value)} aria-label="Causa">
              <option value="">Seleccione la causa…</option>
              {causes.map((c) => <option key={c}>{c}</option>)}
              <option value="__otra">Otra causa…</option>
            </select>
            <input className={inputClass} value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={200}
              placeholder={cause === "__otra" ? "Describa la causa" : "Detalle (opcional)"} aria-label="Detalle de la causa" />
            <Button variant="danger" disabled={pending || !cause || (cause === "__otra" && detail.trim().length < 3)}
              onClick={() => { const c = cause === "__otra" ? detail.trim() : cause; const t = blocking; setBlocking(null); commit(t, "bloqueada", c); }}>
              Bloquear
            </Button>
            <Button variant="ghost" onClick={() => setBlocking(null)}>Cancelar</Button>
          </div>
          <p className="mt-2 text-xs text-muted">Si falta un material o recurso, registre mejor un urgente: notifica al responsable y mide el tiempo de respuesta.</p>
        </div>
      )}
      <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-3 xl:grid-cols-6">
        {COLUMNS.map((col) => {
          const items = optimistic.filter((t) => t.status === col);
          return (
            <section key={col} aria-label={TASK_STATUS_LABELS[col]}
              onDragOver={(e) => { e.preventDefault(); setDragOver(col); }}
              onDragLeave={() => setDragOver((d) => (d === col ? null : d))}
              onDrop={(e) => { e.preventDefault(); setDragOver(null); const t = optimistic.find((x) => x.id === e.dataTransfer.getData("text/plain")); if (t) request(t, col); }}
              className={cn("min-h-40 rounded-lg border border-t-4 border-border bg-slate-50 p-2 dark:bg-slate-900", HEAD[col], dragOver === col && "ring-2 ring-accent")}>
              <h3 className="mb-2 flex items-center justify-between px-1 text-xs font-semibold uppercase tracking-wide text-muted">
                {TASK_STATUS_LABELS[col]}<span className="tabular rounded-full bg-card px-2 py-0.5 ring-1 ring-border">{items.length}</span>
              </h3>
              <ul className="space-y-2">
                {items.map((t) => {
                  const late = t.planned_end && t.planned_end < today && !["completada", "cancelada"].includes(t.status);
                  return (
                    <li key={t.id} draggable={!pending && !readOnly} onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)}
                      className="cursor-grab rounded-md border border-border bg-card p-2 text-sm shadow-sm active:cursor-grabbing">
                      <p className="font-medium leading-snug">{t.title}</p>
                      <p className="mt-0.5 text-xs text-muted">{[t.tag, t.stage].filter(Boolean).join(" · ") || "—"}</p>
                      <p className="mt-1 text-xs">{t.responsible ?? <span className="text-muted">Sin responsable</span>}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                        <span className="tabular">Rep. {formatPercent(t.progress_reported, 0)} · Aprob. <b className="text-foreground">{formatPercent(t.progress_approved, 0)}</b></span>
                        {t.planned_end && <span className={cn(late && "font-semibold text-red-600")}>Fin {formatDate(t.planned_end)}{late ? " (vencida)" : ""}</span>}
                        {t.running && <span className="font-semibold text-blue-600">● En curso</span>}
                      </div>
                      {!readOnly && <label className="mt-2 block">
                        <span className="sr-only">Mover «{t.title}» a</span>
                        <select className="h-8 w-full rounded border border-border bg-card px-1 text-xs" value="" disabled={pending}
                          onChange={(e) => { if (e.target.value) request(t, e.target.value as TaskStatus); }}>
                          <option value="">Mover a…</option>
                          {TARGETS.filter((s) => s !== t.status).map((s) => <option key={s} value={s}>{TASK_STATUS_LABELS[s]}</option>)}
                        </select>
                      </label>}
                    </li>
                  );
                })}
                {items.length === 0 && <li className="px-1 py-4 text-center text-xs text-muted">—</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
