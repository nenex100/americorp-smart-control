import type {
  AppRole, ApprovalStatus, HourType, PriorityLevel, ProjectStatus, TaskStatus, UrgentPriority,
  UrgentStatus, UserStatus,
} from "@/types/domain";

export const ROLE_LABELS: Record<AppRole, string> = {
  jefe: "Jefe de Taller", gerencia: "Gerencia", supervisor: "Supervisor", tecnico: "Técnico", practicante: "Practicante",
};
export const USER_STATUS_LABELS: Record<UserStatus, string> = {
  pendiente: "Pendiente", activo: "Activo", suspendido: "Suspendido", desactivado: "Desactivado",
};
export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  pendiente: "Pendiente", en_ingenieria: "En ingeniería", pendiente_materiales: "Pendiente de materiales",
  en_fabricacion: "En fabricación", en_inspeccion: "En inspección", en_pruebas_fat: "En pruebas FAT",
  en_levantamiento_observaciones: "En levantamiento de observaciones", listo_despacho: "Listo para despacho",
  despachado: "Despachado", finalizado: "Finalizado", suspendido: "Suspendido",
};
export const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  baja: "Baja", media: "Media", alta: "Alta", critica: "Crítica",
};
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  pendiente: "Pendiente", en_progreso: "En progreso", pausada: "Pausada", bloqueada: "Bloqueada",
  completada: "Completada", cancelada: "Cancelada",
};
export const HOUR_TYPE_LABELS: Record<HourType, string> = {
  productiva: "Productiva", apoyo: "Apoyo", espera: "Espera", retrabajo: "Retrabajo",
  administrativa: "Administrativa", capacitacion: "Capacitación", mantenimiento: "Mantenimiento",
  orden_limpieza: "Orden y limpieza",
};
export const APPROVAL_STATUS_LABELS: Record<ApprovalStatus, string> = {
  borrador: "Borrador", enviado: "Enviado", en_revision: "Validado por supervisor", observado: "Observado",
  aprobado: "Aprobado", rechazado: "Rechazado", corregido: "Corregido",
};
export const URGENT_PRIORITY_LABELS: Record<UrgentPriority, string> = {
  P1: "P1 · Crítica", P2: "P2 · Alta", P3: "P3 · Media", P4: "P4 · Baja",
};
export const URGENT_STATUS_LABELS: Record<UrgentStatus, string> = {
  registrado: "Registrado", recibido: "Recibido", en_evaluacion: "En evaluación", asignado: "Asignado",
  en_gestion: "En gestión", pendiente_compra: "Pendiente de compra", pendiente_entrega: "Pendiente de entrega",
  solucionado: "Solucionado", confirmado: "Confirmado", cerrado: "Cerrado", rechazado: "Rechazado",
  reabierto: "Reabierto",
};
export const EXTERNAL_AREAS = ["Compras", "Logística", "Almacén", "Ingeniería", "Proveedor externo", "Mantenimiento", "Seguridad"];

export const NOT_INDICATED = "NO INDICADO";
