import { z } from "zod";

export const HOUR_TYPES = ["productiva", "apoyo", "espera", "retrabajo", "administrativa", "capacitacion", "mantenimiento", "orden_limpieza"] as const;

export const startSchema = z.object({ task_id: z.uuid(), client_id: z.uuid(), hour_type: z.enum(HOUR_TYPES).default("productiva") });
export const progressSchema = z.object({
  task_id: z.uuid(), client_id: z.uuid(),
  progress: z.coerce.number().min(0, "0–100").max(100, "0–100"),
  quantity: z.union([z.literal(""), z.coerce.number().nonnegative()]).optional(),
  note: z.string().trim().max(1000).optional(),
});
export const finishSchema = z.object({ task_id: z.uuid(), client_id: z.uuid(), note: z.string().trim().max(1000).optional() });

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida");
export const manualEntrySchema = z.object({
  client_id: z.uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  task_id: z.union([z.literal(""), z.uuid()]).optional(),
  start: hhmm, end: hhmm,
  hour_type: z.enum(HOUR_TYPES),
  is_overtime: z.enum(["on", ""]).optional(),
  notes: z.string().trim().max(1000).optional(),
}).refine((d) => d.end > d.start, { message: "La hora de fin debe ser posterior al inicio", path: ["end"] })
  .refine((d) => d.task_id || d.hour_type !== "productiva", { message: "Las horas productivas requieren una actividad", path: ["task_id"] });

export const submitReportSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  summary: z.string().trim().min(5, "Describa brevemente lo realizado").max(4000),
  pending: z.string().trim().max(2000).optional(),
  missing: z.string().trim().max(2000).optional(),
  observations: z.string().trim().max(2000).optional(),
});
