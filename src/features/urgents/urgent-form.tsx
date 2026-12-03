"use client";
import { useActionState, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { createUrgent } from "./actions";
import { Alert, Button, Field, inputClass } from "@/components/ui/primitives";
import { useOnline } from "@/components/layout/connection-indicator";
import { cn } from "@/lib/cn";

interface Props {
  categories: { id: number; name: string; is_safety: boolean }[];
  sla: { priority: "P1" | "P2" | "P3" | "P4"; label: string; description: string; first_response_minutes: number }[];
  projects: { id: string; name: string; internal_code: string }[];
  tasks: { id: string; title: string; project_id: string; panel_id: string | null; tag: string | null }[];
  defaults: { project?: string; task?: string; panel?: string };
}

const PRIO_STYLE = { P1: "border-red-500 bg-red-50 text-red-800 dark:bg-red-950", P2: "border-orange-500 bg-orange-50 text-orange-800 dark:bg-orange-950", P3: "border-amber-400 bg-amber-50 text-amber-900 dark:bg-amber-950", P4: "border-slate-400 bg-slate-50 text-slate-700 dark:bg-slate-800" };

function minutesLabel(m: number) { return m < 60 ? `${m} min` : m < 1440 ? `${m / 60} h` : `${m / 1440} día(s)`; }

/** Formulario optimizado para registrar en < 30 s: categoría, descripción, proyecto, urgencia y bloqueo. */
export function UrgentForm({ categories, sla, projects, tasks, defaults }: Props) {
  const [state, action, pending] = useActionState(createUrgent, null);
  const [clientId] = useState(() => crypto.randomUUID());
  const [category, setCategory] = useState<number | null>(null);
  const [project, setProject] = useState(defaults.project ?? "");
  const [task, setTask] = useState(defaults.task ?? "");
  const online = useOnline();
  const fe = (k: string) => (state && !state.ok ? state.fieldErrors?.[k]?.[0] : undefined);
  const isSafety = categories.find((c) => c.id === category)?.is_safety;
  const projectTasks = tasks.filter((t) => t.project_id === project);
  const panelId = tasks.find((t) => t.id === task)?.panel_id ?? defaults.panel ?? "";

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="client_id" value={clientId} />
      <input type="hidden" name="device_created_at" value={new Date().toISOString()} />
      <input type="hidden" name="category_id" value={category ?? ""} />
      <input type="hidden" name="panel_id" value={panelId} />

      <fieldset>
        <legend className="mb-2 text-sm font-medium">1. Categoría <span className="text-red-600">*</span></legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {categories.map((c) => (
            <button type="button" key={c.id} onClick={() => setCategory(c.id)} aria-pressed={category === c.id}
              className={cn("min-h-12 rounded-lg border px-2 py-2 text-left text-sm", category === c.id ? "border-accent bg-blue-50 font-semibold text-accent dark:bg-blue-950" : "border-border bg-card", c.is_safety && "border-red-300")}>
              {c.name}
            </button>
          ))}
        </div>
        {fe("category_id") && <p className="mt-1 text-xs text-red-600">{fe("category_id")}</p>}
      </fieldset>

      {isSafety && (
        <Alert>
          <p className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-4" /> Condición insegura</p>
          <p>Si existe peligro: <b>detenga el trabajo</b>, aleje al personal y comunique de inmediato por los canales oficiales de seguridad (supervisor / área SSOMA). Esta aplicación <b>no sustituye</b> los procedimientos de emergencia.</p>
        </Alert>
      )}

      <Field label="2. ¿Qué necesita? (descripción)" name="description" required error={fe("description")}>
        <textarea id="description" name="description" rows={3} className={`${inputClass} h-auto py-2`} required minLength={5}
          placeholder="Ej.: Faltan 100 terminales tubulares 6 mm² para cableado de fuerza" />
      </Field>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="3. Proyecto" name="project_id" required>
          <select id="project_id" name="project_id" className={inputClass} value={project} onChange={(e) => { setProject(e.target.value); setTask(""); }}>
            <option value="">Taller general</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.internal_code} · {p.name}</option>)}
          </select>
        </Field>
        <Field label="Actividad afectada" name="task_id">
          <select id="task_id" name="task_id" className={inputClass} value={task} onChange={(e) => setTask(e.target.value)} disabled={!project}>
            <option value="">—</option>
            {projectTasks.map((t) => <option key={t.id} value={t.id}>{t.tag ? `${t.tag} · ` : ""}{t.title}</option>)}
          </select>
        </Field>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">4. Nivel de urgencia <span className="text-red-600">*</span></legend>
        <div className="grid gap-2 sm:grid-cols-4">
          {sla.map((s) => (
            <label key={s.priority} className={cn("cursor-pointer rounded-lg border-2 p-3 text-sm has-[:checked]:ring-2 has-[:checked]:ring-accent", PRIO_STYLE[s.priority])}>
              <input type="radio" name="priority" value={s.priority} className="sr-only" required />
              <span className="block font-bold">{s.priority} · {s.label}</span>
              <span className="block text-xs">{s.description}</span>
              <span className="mt-1 block text-xs font-medium">1.ª respuesta: {minutesLabel(s.first_response_minutes)}</span>
            </label>
          ))}
        </div>
        {fe("priority") && <p className="mt-1 text-xs text-red-600">{fe("priority")}</p>}
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">5. ¿Bloquea la producción? <span className="text-red-600">*</span></legend>
        <div className="flex gap-2">
          {[["si", "Sí, estoy detenido"], ["no", "No"]].map(([v, l]) => (
            <label key={v} className="flex flex-1 cursor-pointer items-center justify-center rounded-lg border border-border bg-card p-3 text-sm font-medium has-[:checked]:border-accent has-[:checked]:bg-blue-50 dark:has-[:checked]:bg-blue-950">
              <input type="radio" name="blocks_production" value={v} className="sr-only" required /> {l}
            </label>
          ))}
        </div>
      </fieldset>

      <details className="rounded-lg border border-border p-3">
        <summary className="cursor-pointer text-sm font-medium">Datos complementarios (opcional)</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Field label="Cantidad" name="quantity"><input id="quantity" name="quantity" type="number" step="any" min="0" className={inputClass} /></Field>
          <Field label="Unidad" name="unit"><input id="unit" name="unit" className={inputClass} placeholder="und, m, rollo…" /></Field>
          <Field label="Fecha requerida" name="required_by"><input id="required_by" name="required_by" type="date" className={inputClass} /></Field>
          <Field label="Marca" name="brand"><input id="brand" name="brand" className={inputClass} /></Field>
          <Field label="Modelo" name="model"><input id="model" name="model" className={inputClass} /></Field>
          <Field label="N.º de parte" name="part_number"><input id="part_number" name="part_number" className={inputClass} /></Field>
          <div className="sm:col-span-3"><Field label="Impacto" name="impact"><input id="impact" name="impact" className={inputClass} /></Field></div>
          <div className="sm:col-span-3"><Field label="Solución sugerida" name="suggested_solution"><input id="suggested_solution" name="suggested_solution" className={inputClass} /></Field></div>
        </div>
        <p className="mt-2 text-xs text-muted">Fotografías: puede adjuntarlas en la ficha del urgente después de registrarlo. Audio: Fase 5.</p>
      </details>

      {!online && <Alert>Sin conexión. El urgente NO se enviará hasta recuperar señal. Si es una emergencia, comuníquela por teléfono o radio.</Alert>}
      {state && !state.ok && <Alert>{state.error}</Alert>}
      <Button type="submit" variant="danger" size="lg" className="w-full" disabled={pending || !online}>
        {pending ? "Enviando…" : "ENVIAR URGENTE"}
      </Button>
    </form>
  );
}
