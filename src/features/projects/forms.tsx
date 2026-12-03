"use client";
import { ActionForm } from "@/components/ui/action-form";
import { Field, inputClass } from "@/components/ui/primitives";
import { PRIORITY_LABELS, PROJECT_STATUS_LABELS } from "@/config/labels";
import { addMember, createPanel, createProject, createTask, updateProjectStatus } from "./actions";

type U = { id: string; full_name: string | null; email: string; role?: string | null };
const userLabel = (u: U) => `${u.full_name ?? u.email}${u.role ? ` (${u.role})` : ""}`;

export function ProjectForm({ supervisors }: { supervisors: U[] }) {
  return (
    <ActionForm action={createProject} submitLabel="Crear proyecto">
      {(fe) => (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Código interno" name="internal_code" required error={fe("internal_code")}><input id="internal_code" name="internal_code" className={inputClass} required /></Field>
          <Field label="Código SAP" name="sap_code"><input id="sap_code" name="sap_code" className={inputClass} /></Field>
          <div className="sm:col-span-2"><Field label="Nombre del proyecto" name="name" required error={fe("name")}><input id="name" name="name" className={inputClass} required /></Field></div>
          <Field label="Cliente" name="client_name" hint="Se crea si no existe"><input id="client_name" name="client_name" className={inputClass} /></Field>
          <Field label="Orden de compra" name="purchase_order"><input id="purchase_order" name="purchase_order" className={inputClass} /></Field>
          <Field label="Supervisor" name="supervisor_id">
            <select id="supervisor_id" name="supervisor_id" className={inputClass} defaultValue="">
              <option value="">— Sin asignar —</option>
              {supervisors.map((u) => <option key={u.id} value={u.id}>{userLabel(u)}</option>)}
            </select>
          </Field>
          <Field label="Prioridad" name="priority" required>
            <select id="priority" name="priority" className={inputClass} defaultValue="media">
              {Object.entries(PRIORITY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="Fecha de inicio" name="start_date"><input type="date" id="start_date" name="start_date" className={inputClass} /></Field>
          <Field label="Entrega contractual" name="contract_due_date" error={fe("contract_due_date")}><input type="date" id="contract_due_date" name="contract_due_date" className={inputClass} /></Field>
          <Field label="HH presupuestadas" name="budgeted_hours" error={fe("budgeted_hours")}><input type="number" step="0.5" min="0" id="budgeted_hours" name="budgeted_hours" className={inputClass} /></Field>
          <Field label="Cantidad de tableros" name="planned_panel_count"><input type="number" min="0" id="planned_panel_count" name="planned_panel_count" className={inputClass} /></Field>
          <div className="sm:col-span-2"><Field label="Descripción" name="description"><textarea id="description" name="description" rows={2} className={`${inputClass} h-auto py-2`} /></Field></div>
          <div className="sm:col-span-2"><Field label="Alcance" name="scope"><textarea id="scope" name="scope" rows={3} className={`${inputClass} h-auto py-2`} /></Field></div>
          <input type="hidden" name="status" value="pendiente" />
        </div>
      )}
    </ActionForm>
  );
}

export function ProjectStatusForm({ projectId, status, blocked, reason, planned }: { projectId: string; status: string; blocked: boolean; reason: string | null; planned: number }) {
  return (
    <ActionForm action={updateProjectStatus} submitLabel="Actualizar estado">
      <input type="hidden" name="project_id" value={projectId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Etapa / estado" name="status">
          <select id="status" name="status" defaultValue={status} className={inputClass}>
            {Object.entries(PROJECT_STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Avance planificado (%)" name="planned_progress" hint="Referencia de línea base (Curva S en Fase 2)">
          <input type="number" min="0" max="100" step="0.1" id="planned_progress" name="planned_progress" defaultValue={planned} className={inputClass} />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_blocked" value="on" defaultChecked={blocked} /> BLOQUEADO (coexiste con la etapa)</label>
      <Field label="Motivo del bloqueo" name="blocked_reason"><input id="blocked_reason" name="blocked_reason" defaultValue={reason ?? ""} className={inputClass} /></Field>
    </ActionForm>
  );
}

export function PanelForm({ projectId, types, users }: { projectId: string; types: { id: string; name: string }[]; users: U[] }) {
  const txt: [string, string][] = [
    ["power_voltage", "Tensión de fuerza"], ["control_voltage", "Tensión de control"], ["rated_current", "Corriente nominal"],
    ["frequency", "Frecuencia"], ["power_rating", "Potencia"], ["operating_altitude", "Altitud de operación"],
    ["dimensions", "Dimensiones (mm)"], ["enclosure_material", "Material del gabinete"], ["ip_rating", "Grado IP"],
    ["nema_rating", "Clasificación NEMA"], ["ral_color", "Color RAL"], ["enclosure_brand", "Marca del gabinete"],
    ["manufacturer", "Fabricante"], ["serial_number", "N.º de serie"],
  ];
  return (
    <ActionForm action={createPanel} submitLabel="Crear tablero">
      {(fe) => (
        <>
          <input type="hidden" name="project_id" value={projectId} />
          <p className="text-xs text-muted">Deje vacío lo que no conozca: se mostrará como NO INDICADO. No ingrese valores supuestos.</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="TAG" name="tag" required error={fe("tag")}><input id="tag" name="tag" className={inputClass} required /></Field>
            <Field label="Código interno" name="internal_code" required error={fe("internal_code")}><input id="internal_code" name="internal_code" className={inputClass} required /></Field>
            <Field label="Tipo de tablero" name="panel_type_id">
              <select id="panel_type_id" name="panel_type_id" className={inputClass} defaultValue="">
                <option value="">NO INDICADO</option>{types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </Field>
            {txt.map(([k, l]) => <Field key={k} label={l} name={k}><input id={k} name={k} className={inputClass} /></Field>)}
            <Field label="Responsable" name="responsible_id">
              <select id="responsible_id" name="responsible_id" className={inputClass} defaultValue="">
                <option value="">—</option>{users.map((u) => <option key={u.id} value={u.id}>{userLabel(u)}</option>)}
              </select>
            </Field>
            <Field label="Modalidad" name="fabrication_mode">
              <select id="fabrication_mode" name="fabrication_mode" className={inputClass} defaultValue="">
                <option value="">NO INDICADO</option><option value="interna">Interna</option><option value="tercerizada">Tercerizada</option><option value="mixta">Mixta</option>
              </select>
            </Field>
            <Field label="HH planificadas" name="planned_hours"><input type="number" step="0.5" min="0" id="planned_hours" name="planned_hours" className={inputClass} /></Field>
            <Field label="Fecha de entrega" name="due_date"><input type="date" id="due_date" name="due_date" className={inputClass} /></Field>
          </div>
          <Field label="Equipos principales" name="main_equipment"><textarea id="main_equipment" name="main_equipment" rows={2} className={`${inputClass} h-auto py-2`} /></Field>
          <Field label="Descripción" name="description"><textarea id="description" name="description" rows={2} className={`${inputClass} h-auto py-2`} /></Field>
        </>
      )}
    </ActionForm>
  );
}

export function TaskForm({ projectId, panels, stages, users }:
  { projectId: string; panels: { id: string; tag: string }[]; stages: { id: number; name: string }[]; users: U[] }) {
  return (
    <ActionForm action={createTask} submitLabel="Crear y asignar actividad" resetOnSuccess>
      {(fe) => (
        <>
          <input type="hidden" name="project_id" value={projectId} />
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-3"><Field label="Actividad" name="title" required error={fe("title")}><input id="title" name="title" className={inputClass} required /></Field></div>
            <Field label="Tablero (TAG)" name="panel_id">
              <select id="panel_id" name="panel_id" className={inputClass} defaultValue=""><option value="">General del proyecto</option>{panels.map((p) => <option key={p.id} value={p.id}>{p.tag}</option>)}</select>
            </Field>
            <Field label="Etapa" name="stage_id">
              <select id="stage_id" name="stage_id" className={inputClass} defaultValue=""><option value="">—</option>{stages.map((s) => <option key={s.id} value={s.id}>{s.id}. {s.name}</option>)}</select>
            </Field>
            <Field label="Responsable" name="responsible_id" required error={fe("responsible_id")}>
              <select id="responsible_id" name="responsible_id" className={inputClass} required defaultValue=""><option value="" disabled>Seleccione…</option>{users.map((u) => <option key={u.id} value={u.id}>{userLabel(u)}</option>)}</select>
            </Field>
            <Field label="Personal de apoyo" name="support_ids" hint="Ctrl/Cmd + clic para varios">
              <select id="support_ids" name="support_ids" multiple className={`${inputClass} h-24 py-1`}>{users.map((u) => <option key={u.id} value={u.id}>{userLabel(u)}</option>)}</select>
            </Field>
            <Field label="Inicio planificado" name="planned_start"><input type="date" id="planned_start" name="planned_start" className={inputClass} /></Field>
            <Field label="Fin planificado" name="planned_end" error={fe("planned_end")}><input type="date" id="planned_end" name="planned_end" className={inputClass} /></Field>
            <Field label="HH estimadas" name="estimated_hours"><input type="number" step="0.25" min="0" id="estimated_hours" name="estimated_hours" className={inputClass} /></Field>
            <Field label="Ponderación (%)" name="weight" hint="Peso dentro del tablero/proyecto" error={fe("weight")}><input type="number" step="0.1" min="0" max="100" id="weight" name="weight" className={inputClass} /></Field>
            <Field label="Cantidad planificada" name="planned_quantity"><input type="number" step="any" min="0" id="planned_quantity" name="planned_quantity" className={inputClass} /></Field>
            <Field label="Unidad" name="unit"><input id="unit" name="unit" placeholder="und, m, pto…" className={inputClass} /></Field>
            <Field label="Complejidad (1–5)" name="complexity"><input type="number" min="1" max="5" id="complexity" name="complexity" className={inputClass} /></Field>
            <Field label="Prioridad" name="priority">
              <select id="priority" name="priority" className={inputClass} defaultValue="media">{Object.entries(PRIORITY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="requires_supervision" value="on" /> Requiere supervisión (practicantes)</label>
          <Field label="Descripción / instrucciones" name="description"><textarea id="description" name="description" rows={2} className={`${inputClass} h-auto py-2`} /></Field>
        </>
      )}
    </ActionForm>
  );
}

export function MemberForm({ projectId, users }: { projectId: string; users: U[] }) {
  return (
    <ActionForm action={addMember} submitLabel="Agregar al proyecto" className="flex flex-wrap items-end gap-2" resetOnSuccess>
      <input type="hidden" name="project_id" value={projectId} />
      <select name="user_id" className={`${inputClass} w-72`} required defaultValue="" aria-label="Trabajador">
        <option value="" disabled>Seleccione trabajador…</option>{users.map((u) => <option key={u.id} value={u.id}>{userLabel(u)}</option>)}
      </select>
    </ActionForm>
  );
}
