import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildTable, type ExportColumn, type ExportTable } from "@/services/export/table";
import { formatDate, formatDateTime } from "@/lib/format";
import { slaState } from "@/lib/time";
import {
  APPROVAL_STATUS_LABELS, HOUR_TYPE_LABELS, ROLE_LABELS, TASK_STATUS_LABELS, URGENT_STATUS_LABELS,
} from "@/config/labels";
import type { AppRole, ApprovalStatus, HourType, Profile, TaskStatus, UrgentStatus } from "@/types/domain";

export const EXPORT_KINDS = ["urgentes", "horas", "reportes", "actividades"] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];

/** Roles que pueden usar cada exportación (además, RLS limita las filas visibles). */
export const EXPORT_ROLES: Record<ExportKind, AppRole[]> = {
  urgentes: ["jefe", "supervisor", "tecnico", "practicante"],
  horas: ["jefe", "supervisor", "tecnico", "practicante"],
  reportes: ["jefe", "supervisor"],
  actividades: ["jefe", "supervisor"],
};

const PAGE = 1000; // límite por solicitud de PostgREST en Supabase
const MAX_ROWS = 20000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f-]{36}$/i;
const CLOSED_URGENT: UrgentStatus[] = ["cerrado", "rechazado", "confirmado"];

type Q = URLSearchParams;
const date = (q: Q, k: string) => { const v = q.get(k); return v && DATE_RE.test(v) ? v : null; };
const uuid = (q: Q, k: string) => { const v = q.get(k); return v && UUID_RE.test(v) ? v : null; };
const oneOf = <T extends string>(q: Q, k: string, allowed: readonly T[]) => { const v = q.get(k); return v && (allowed as readonly string[]).includes(v) ? (v as T) : null; };

/** Recorre todas las páginas de una consulta (las filas siguen limitadas por RLS). */
async function fetchAll<T>(make: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await make(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) break;
  }
  return out;
}

const hrs = (n: number | null | undefined) => (n === null || n === undefined ? null : Math.round(Number(n) * 100) / 100);

export async function buildExport(kind: ExportKind, q: Q, supabase: SupabaseClient, profile: Profile, generatedAt: Date): Promise<ExportTable> {
  const meta = [`Generado: ${formatDateTime(generatedAt)} por ${profile.full_name ?? profile.email}`, "Incluye solo la información que su rol tiene permiso de ver."];
  switch (kind) {
    case "urgentes": return urgents(q, supabase, profile, meta, generatedAt);
    case "horas": return hours(q, supabase, meta);
    case "reportes": return reports(q, supabase, meta);
    case "actividades": return tasks(q, supabase, meta);
  }
}

async function urgents(q: Q, supabase: SupabaseClient, profile: Profile, meta: string[], now: Date): Promise<ExportTable> {
  const ver = oneOf(q, "ver", ["abiertos", "mios", "todos"] as const) ?? "abiertos";
  const prioridad = oneOf(q, "prioridad", ["P1", "P2", "P3", "P4"] as const);
  const estado = oneOf(q, "estado", Object.keys(URGENT_STATUS_LABELS) as UrgentStatus[]);
  const proyecto = uuid(q, "proyecto");
  const desde = date(q, "desde"); const hasta = date(q, "hasta");
  type R = { code: string; created_at: string; priority: string; original_priority: string; status: UrgentStatus; description: string; blocks_production: boolean; quantity: number | null; unit: string | null; brand: string | null; model: string | null; part_number: string | null; required_by: string | null; assigned_area: string | null; committed_date: string | null; first_response_due: string; first_response_at: string | null; resolution_due: string | null; solved_at: string | null; confirmed_at: string | null; closed_at: string | null; solution: string | null; purchase_request_ref: string | null; purchase_order_ref: string | null; projects: { internal_code: string } | null; panels: { tag: string } | null; tasks: { title: string } | null; requester: { full_name: string | null } | null; assignee: { full_name: string | null } | null; request_categories: { name: string } | null };
  const rows = await fetchAll<R>((a, b) => {
    let s = supabase.from("urgent_requests")
      .select("code, created_at, priority, original_priority, status, description, blocks_production, quantity, unit, brand, model, part_number, required_by, assigned_area, committed_date, first_response_due, first_response_at, resolution_due, solved_at, confirmed_at, closed_at, solution, purchase_request_ref, purchase_order_ref, projects(internal_code), panels(tag), tasks(title), requester:requester_id(full_name), assignee:assigned_user_id(full_name), request_categories(name)")
      .order("created_at", { ascending: false });
    if (ver === "abiertos") s = s.not("status", "in", `(${CLOSED_URGENT.join(",")})`);
    if (ver === "mios") s = s.eq("requester_id", profile.id);
    if (prioridad) s = s.eq("priority", prioridad);
    if (estado) s = s.eq("status", estado);
    if (proyecto) s = s.eq("project_id", proyecto);
    if (desde) s = s.gte("created_at", `${desde}T00:00:00-05:00`);
    if (hasta) s = s.lte("created_at", `${hasta}T23:59:59-05:00`);
    return s.range(a, b);
  });
  const filtros = [`Vista: ${ver}`, prioridad && `Prioridad: ${prioridad}`, estado && `Estado: ${URGENT_STATUS_LABELS[estado]}`, desde && `Desde: ${formatDate(desde)}`, hasta && `Hasta: ${formatDate(hasta)}`].filter(Boolean).join(" · ");
  const SLA_LABEL = { cumplido: "Cumplido", vencido_cumplido: "Fuera de plazo", vencido: "Vencido (sin respuesta)", por_vencer: "Por vencer", en_plazo: "En plazo", sin_plazo: "N/D" } as const;
  const sla = (r: R) => SLA_LABEL[slaState(r.first_response_due, r.first_response_at, now.getTime())];
  const cols: ExportColumn<R>[] = [
    { header: "Código", value: (r) => r.code, width: 15 },
    { header: "Registrado", value: (r) => formatDateTime(r.created_at), width: 17 },
    { header: "Prioridad", value: (r) => r.priority, width: 9 },
    { header: "Prioridad original", value: (r) => r.original_priority, width: 10 },
    { header: "Estado", value: (r) => URGENT_STATUS_LABELS[r.status], width: 16 },
    { header: "Categoría", value: (r) => r.request_categories?.name, width: 24 },
    { header: "Descripción", value: (r) => r.description, width: 50 },
    { header: "Proyecto", value: (r) => r.projects?.internal_code ?? "Taller general", width: 16 },
    { header: "Tablero", value: (r) => r.panels?.tag },
    { header: "Actividad", value: (r) => r.tasks?.title, width: 28 },
    { header: "Solicitante", value: (r) => r.requester?.full_name, width: 22 },
    { header: "Bloquea producción", value: (r) => r.blocks_production },
    { header: "Cantidad", value: (r) => r.quantity === null ? null : Number(r.quantity) },
    { header: "Unidad", value: (r) => r.unit },
    { header: "Marca", value: (r) => r.brand },
    { header: "Modelo", value: (r) => r.model },
    { header: "N.º de parte", value: (r) => r.part_number },
    { header: "Fecha requerida", value: (r) => r.required_by ? formatDate(r.required_by) : null },
    { header: "Área responsable", value: (r) => r.assigned_area, width: 16 },
    { header: "Responsable", value: (r) => r.assignee?.full_name, width: 20 },
    { header: "Fecha comprometida", value: (r) => r.committed_date ? formatDateTime(r.committed_date) : null, width: 17 },
    { header: "Vence 1.ª respuesta", value: (r) => formatDateTime(r.first_response_due), width: 17 },
    { header: "1.ª respuesta", value: (r) => r.first_response_at ? formatDateTime(r.first_response_at) : null, width: 17 },
    { header: "SLA de respuesta", value: sla, width: 18 },
    { header: "Solucionado", value: (r) => r.solved_at ? formatDateTime(r.solved_at) : null, width: 17 },
    { header: "Confirmado", value: (r) => r.confirmed_at ? formatDateTime(r.confirmed_at) : null, width: 17 },
    { header: "Cerrado", value: (r) => r.closed_at ? formatDateTime(r.closed_at) : null, width: 17 },
    { header: "Solución", value: (r) => r.solution, width: 40 },
    { header: "Ref. requerimiento de compra", value: (r) => r.purchase_request_ref },
    { header: "Ref. orden de compra", value: (r) => r.purchase_order_ref },
  ];
  return buildTable("Urgentes", [...meta, `Filtros: ${filtros}`], cols, rows);
}

async function hours(q: Q, supabase: SupabaseClient, meta: string[]): Promise<ExportTable> {
  const desde = date(q, "desde"); const hasta = date(q, "hasta");
  const proyecto = uuid(q, "proyecto");
  const estado = oneOf(q, "estado", ["aprobado", "todos"] as const) ?? "todos";
  type R = { report_date: string; started_at: string; ended_at: string | null; hours: number; hour_type: HourType; is_overtime: boolean; source: string; notes: string | null; report_status: ApprovalStatus; user: { full_name: string | null; role: AppRole | null } | null; projects: { internal_code: string } | null; tasks: { title: string; panels: { tag: string } | null } | null };
  const rows = await fetchAll<R>((a, b) => {
    let s = supabase.from("v_time_entries")
      .select("report_date, started_at, ended_at, hours, hour_type, is_overtime, source, notes, report_status, user:user_id(full_name, role), projects(internal_code), tasks(title, panels(tag))")
      .order("report_date", { ascending: false }).order("started_at");
    if (desde) s = s.gte("report_date", desde);
    if (hasta) s = s.lte("report_date", hasta);
    if (proyecto) s = s.eq("project_id", proyecto);
    if (estado === "aprobado") s = s.eq("report_status", "aprobado");
    return s.range(a, b);
  });
  const filtros = [`Estado: ${estado === "aprobado" ? "solo aprobadas (oficial)" : "todas (incluye no aprobadas)"}`, desde && `Desde: ${formatDate(desde)}`, hasta && `Hasta: ${formatDate(hasta)}`].filter(Boolean).join(" · ");
  const cols: ExportColumn<R>[] = [
    { header: "Fecha", value: (r) => formatDate(r.report_date), width: 11 },
    { header: "Trabajador", value: (r) => r.user?.full_name, width: 24 },
    { header: "Rol", value: (r) => (r.user?.role ? ROLE_LABELS[r.user.role] : null) },
    { header: "Proyecto", value: (r) => r.projects?.internal_code ?? "Sin proyecto", width: 16 },
    { header: "Tablero", value: (r) => r.tasks?.panels?.tag },
    { header: "Actividad", value: (r) => r.tasks?.title, width: 30 },
    { header: "Tipo de hora", value: (r) => HOUR_TYPE_LABELS[r.hour_type], width: 16 },
    { header: "Inicio", value: (r) => formatDateTime(r.started_at), width: 17 },
    { header: "Fin", value: (r) => (r.ended_at ? formatDateTime(r.ended_at) : "En curso"), width: 17 },
    { header: "Horas", value: (r) => hrs(r.hours), numFmt: "0.00" },
    { header: "Hora extra", value: (r) => r.is_overtime },
    { header: "Origen", value: (r) => (r.source === "tiempo_real" ? "Tiempo real" : r.source === "manual" ? "Registro manual" : r.source) },
    { header: "Estado del reporte", value: (r) => APPROVAL_STATUS_LABELS[r.report_status], width: 14 },
    { header: "Notas", value: (r) => r.notes, width: 30 },
  ];
  const t = buildTable("Horas-hombre", [...meta, `Filtros: ${filtros}`], cols, rows);
  const total = rows.reduce((a, r) => a + Number(r.hours), 0);
  const aprob = rows.filter((r) => r.report_status === "aprobado").reduce((a, r) => a + Number(r.hours), 0);
  t.meta.push(`Total horas: ${hrs(total)} · Aprobadas: ${hrs(aprob)}`);
  return t;
}

async function reports(q: Q, supabase: SupabaseClient, meta: string[]): Promise<ExportTable> {
  const desde = date(q, "desde"); const hasta = date(q, "hasta");
  const estado = oneOf(q, "estado", Object.keys(APPROVAL_STATUS_LABELS) as ApprovalStatus[]);
  type R = { id: string; report_date: string; status: ApprovalStatus; summary: string | null; pending_items: string | null; missing_materials: string | null; observations: string | null; submitted_at: string | null; supervisor_reviewed_at: string | null; decided_at: string | null; last_comment: string | null; user: { full_name: string | null } | null; supervisor: { full_name: string | null } | null; approver: { full_name: string | null } | null };
  const rows = await fetchAll<R>((a, b) => {
    let s = supabase.from("daily_reports")
      .select("id, report_date, status, summary, pending_items, missing_materials, observations, submitted_at, supervisor_reviewed_at, decided_at, last_comment, user:user_id(full_name), supervisor:supervisor_id(full_name), approver:approver_id(full_name)")
      .order("report_date", { ascending: false });
    if (desde) s = s.gte("report_date", desde);
    if (hasta) s = s.lte("report_date", hasta);
    if (estado) s = s.eq("status", estado);
    return s.range(a, b);
  });
  // Horas por reporte (en lotes para no exceder la longitud de la URL).
  const totals = new Map<string, number>();
  for (let i = 0; i < rows.length; i += 200) {
    const ids = rows.slice(i, i + 200).map((r) => r.id);
    const entries = await fetchAll<{ daily_report_id: string; hours: number }>((a, b) =>
      supabase.from("v_time_entries").select("daily_report_id, hours").in("daily_report_id", ids).range(a, b));
    for (const e of entries) totals.set(e.daily_report_id, (totals.get(e.daily_report_id) ?? 0) + Number(e.hours));
  }
  const filtros = [estado && `Estado: ${APPROVAL_STATUS_LABELS[estado]}`, desde && `Desde: ${formatDate(desde)}`, hasta && `Hasta: ${formatDate(hasta)}`].filter(Boolean).join(" · ") || "ninguno";
  const cols: ExportColumn<R>[] = [
    { header: "Fecha", value: (r) => formatDate(r.report_date), width: 11 },
    { header: "Trabajador", value: (r) => r.user?.full_name, width: 24 },
    { header: "Estado", value: (r) => APPROVAL_STATUS_LABELS[r.status], width: 13 },
    { header: "Horas registradas", value: (r) => hrs(totals.get(r.id) ?? 0), numFmt: "0.00" },
    { header: "Resumen", value: (r) => r.summary, width: 40 },
    { header: "Pendientes", value: (r) => r.pending_items, width: 30 },
    { header: "Materiales faltantes", value: (r) => r.missing_materials, width: 30 },
    { header: "Observaciones", value: (r) => r.observations, width: 30 },
    { header: "Enviado", value: (r) => (r.submitted_at ? formatDateTime(r.submitted_at) : null), width: 17 },
    { header: "Supervisor", value: (r) => r.supervisor?.full_name, width: 20 },
    { header: "Revisado por supervisor", value: (r) => (r.supervisor_reviewed_at ? formatDateTime(r.supervisor_reviewed_at) : null), width: 17 },
    { header: "Decidido por", value: (r) => r.approver?.full_name, width: 20 },
    { header: "Fecha de decisión", value: (r) => (r.decided_at ? formatDateTime(r.decided_at) : null), width: 17 },
    { header: "Último comentario", value: (r) => r.last_comment, width: 30 },
  ];
  return buildTable("Reportes diarios", [...meta, `Filtros: ${filtros}`], cols, rows);
}

async function tasks(q: Q, supabase: SupabaseClient, meta: string[]): Promise<ExportTable> {
  const proyecto = uuid(q, "proyecto");
  type R = { title: string; status: TaskStatus; weight: number | null; estimated_hours: number | null; progress_reported: number; progress_approved: number; planned_start: string | null; planned_end: string | null; projects: { internal_code: string } | null; panels: { tag: string } | null; production_stages: { name: string } | null; responsible: { full_name: string | null } | null };
  const rows = await fetchAll<R>((a, b) => {
    let s = supabase.from("tasks")
      .select("title, status, weight, estimated_hours, progress_reported, progress_approved, planned_start, planned_end, projects(internal_code), panels(tag), production_stages(name), responsible:responsible_id(full_name)")
      .order("created_at");
    if (proyecto) s = s.eq("project_id", proyecto);
    return s.range(a, b);
  });
  const cols: ExportColumn<R>[] = [
    { header: "Proyecto", value: (r) => r.projects?.internal_code, width: 16 },
    { header: "Tablero", value: (r) => r.panels?.tag },
    { header: "Etapa", value: (r) => r.production_stages?.name, width: 22 },
    { header: "Actividad", value: (r) => r.title, width: 34 },
    { header: "Responsable", value: (r) => r.responsible?.full_name, width: 22 },
    { header: "Estado", value: (r) => TASK_STATUS_LABELS[r.status], width: 12 },
    { header: "Peso", value: (r) => (r.weight === null ? null : Number(r.weight)) },
    { header: "Horas estimadas", value: (r) => hrs(r.estimated_hours), numFmt: "0.00" },
    { header: "Avance reportado %", value: (r) => Number(r.progress_reported), numFmt: "0.0" },
    { header: "Avance aprobado %", value: (r) => Number(r.progress_approved), numFmt: "0.0" },
    { header: "Inicio planificado", value: (r) => (r.planned_start ? formatDate(r.planned_start) : null) },
    { header: "Fin planificado", value: (r) => (r.planned_end ? formatDate(r.planned_end) : null) },
  ];
  return buildTable("Actividades", meta, cols, rows);
}
