import { z } from "zod";

const optText = (max = 500) => z.string().trim().max(max).optional().or(z.literal(""));
const optDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida").optional().or(z.literal(""));
const optNum = z.union([z.literal(""), z.coerce.number().nonnegative("Debe ser ≥ 0")]).optional();
const optUuid = z.union([z.literal(""), z.uuid()]).optional();
export const PRIORITIES = ["baja", "media", "alta", "critica"] as const;
export const PROJECT_STATUSES = [
  "pendiente", "en_ingenieria", "pendiente_materiales", "en_fabricacion", "en_inspeccion", "en_pruebas_fat",
  "en_levantamiento_observaciones", "listo_despacho", "despachado", "finalizado", "suspendido",
] as const;

export const projectSchema = z.object({
  internal_code: z.string().trim().min(2, "Requerido").max(40),
  sap_code: optText(40),
  name: z.string().trim().min(3, "Requerido").max(160),
  client_name: optText(160),
  purchase_order: optText(60),
  description: optText(2000),
  scope: optText(4000),
  supervisor_id: optUuid,
  start_date: optDate,
  contract_due_date: optDate,
  projected_end_date: optDate,
  budgeted_hours: optNum,
  planned_panel_count: optNum,
  priority: z.enum(PRIORITIES),
  status: z.enum(PROJECT_STATUSES).default("pendiente"),
  notes: optText(4000),
}).refine((d) => !d.start_date || !d.contract_due_date || d.contract_due_date >= d.start_date, {
  message: "La entrega no puede ser anterior al inicio", path: ["contract_due_date"],
});

export const projectStatusSchema = z.object({
  project_id: z.uuid(),
  status: z.enum(PROJECT_STATUSES),
  is_blocked: z.enum(["on", ""]).optional(),
  blocked_reason: optText(500),
  planned_progress: z.coerce.number().min(0).max(100),
});

export const panelSchema = z.object({
  project_id: z.uuid(),
  internal_code: z.string().trim().min(2, "Requerido").max(40),
  tag: z.string().trim().min(1, "Requerido").max(40),
  serial_number: optText(60),
  panel_type_id: optUuid,
  description: optText(1000),
  power_voltage: optText(40), control_voltage: optText(40), rated_current: optText(40), frequency: optText(20),
  power_rating: optText(40), operating_altitude: optText(40), dimensions: optText(60),
  enclosure_material: optText(60), ip_rating: optText(20), nema_rating: optText(20), ral_color: optText(20),
  enclosure_brand: optText(60), main_equipment: optText(1000), manufacturer: optText(60),
  responsible_id: optUuid,
  fabrication_mode: z.union([z.literal(""), z.enum(["interna", "tercerizada", "mixta"])]).optional(),
  planned_hours: optNum,
  due_date: optDate,
});

export const taskSchema = z.object({
  project_id: z.uuid(),
  panel_id: optUuid,
  stage_id: z.union([z.literal(""), z.coerce.number().int().min(1).max(32767)]).optional(),
  title: z.string().trim().min(3, "Requerido").max(200),
  description: optText(2000),
  responsible_id: z.uuid({ message: "Seleccione responsable" }),
  support_ids: z.array(z.uuid()).default([]),
  planned_start: optDate,
  planned_end: optDate,
  estimated_hours: optNum,
  planned_quantity: optNum,
  unit: optText(20),
  complexity: z.union([z.literal(""), z.coerce.number().int().min(1).max(5)]).optional(),
  weight: z.union([z.literal(""), z.coerce.number().min(0).max(100)]).optional(),
  priority: z.enum(PRIORITIES),
  requires_supervision: z.enum(["on", ""]).optional(),
}).refine((d) => !d.planned_start || !d.planned_end || d.planned_end >= d.planned_start, {
  message: "El fin no puede ser anterior al inicio", path: ["planned_end"],
});

export const memberSchema = z.object({ project_id: z.uuid(), user_id: z.uuid() });

export const TASK_STATUSES = ["pendiente", "en_progreso", "pausada", "bloqueada", "completada", "cancelada"] as const;
/** Cambio de estado desde el Kanban. "En progreso" lo inicia solo el trabajador (Mi jornada). */
export const taskStatusSchema = z.object({
  task_id: z.uuid(),
  status: z.enum(TASK_STATUSES).refine((s) => s !== "en_progreso", "Solo el trabajador inicia la actividad desde Mi jornada"),
  cause: z.string().trim().max(200).optional(),
}).refine((d) => d.status !== "bloqueada" || (d.cause?.length ?? 0) >= 3, { message: "Indique la causa del bloqueo", path: ["cause"] });
