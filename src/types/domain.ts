// Tipos de dominio alineados con supabase/migrations. Regenerables con `supabase gen types`.
export type AppRole = "jefe" | "gerencia" | "supervisor" | "tecnico" | "practicante";
export type UserStatus = "pendiente" | "activo" | "suspendido" | "desactivado";
export type ProjectStatus =
  | "pendiente" | "en_ingenieria" | "pendiente_materiales" | "en_fabricacion" | "en_inspeccion"
  | "en_pruebas_fat" | "en_levantamiento_observaciones" | "listo_despacho" | "despachado"
  | "finalizado" | "suspendido";
export type PriorityLevel = "baja" | "media" | "alta" | "critica";
export type TaskStatus = "pendiente" | "en_progreso" | "pausada" | "bloqueada" | "completada" | "cancelada";
export type HourType =
  | "productiva" | "apoyo" | "espera" | "retrabajo" | "administrativa"
  | "capacitacion" | "mantenimiento" | "orden_limpieza";
export type ApprovalStatus =
  | "borrador" | "enviado" | "en_revision" | "observado" | "aprobado" | "rechazado" | "corregido";
export type UrgentPriority = "P1" | "P2" | "P3" | "P4";
export type UrgentStatus =
  | "registrado" | "recibido" | "en_evaluacion" | "asignado" | "en_gestion" | "pendiente_compra"
  | "pendiente_entrega" | "solucionado" | "confirmado" | "cerrado" | "rechazado" | "reabierto";

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  requested_position: string | null;
  specialty: string | null;
  phone: string | null;
  role: AppRole | null;
  status: UserStatus;
  onboarding_completed: boolean;
  created_at: string;
}

export interface Project {
  id: string;
  sap_code: string | null;
  internal_code: string;
  name: string;
  client_id: string | null;
  purchase_order: string | null;
  description: string | null;
  scope: string | null;
  manager_id: string | null;
  supervisor_id: string | null;
  start_date: string | null;
  contract_due_date: string | null;
  projected_end_date: string | null;
  budgeted_hours: number | null;
  planned_panel_count: number | null;
  priority: PriorityLevel;
  status: ProjectStatus;
  is_blocked: boolean;
  blocked_reason: string | null;
  planned_progress: number;
  notes: string | null;
  is_demo: boolean;
}

export interface Task {
  id: string;
  project_id: string;
  panel_id: string | null;
  stage_id: number | null;
  title: string;
  description: string | null;
  responsible_id: string | null;
  planned_start: string | null;
  planned_end: string | null;
  estimated_hours: number | null;
  weight: number | null;
  priority: PriorityLevel;
  status: TaskStatus;
  progress_reported: number;
  progress_approved: number;
}

export interface TimeEntry {
  id: string;
  user_id: string;
  task_id: string | null;
  project_id: string | null;
  hour_type: HourType;
  source: "tiempo_real" | "manual";
  started_at: string;
  ended_at: string | null;
  is_overtime: boolean;
  notes: string | null;
  daily_report_id: string;
}

export type ActionResult<T = undefined> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> };
