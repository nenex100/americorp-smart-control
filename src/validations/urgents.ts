import { z } from "zod";

export const URGENT_PRIORITIES = ["P1", "P2", "P3", "P4"] as const;
export const URGENT_STATUSES = ["registrado", "recibido", "en_evaluacion", "asignado", "en_gestion", "pendiente_compra",
  "pendiente_entrega", "solucionado", "confirmado", "cerrado", "rechazado", "reabierto"] as const;
const opt = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));

export const urgentSchema = z.object({
  client_id: z.uuid(),
  category_id: z.coerce.number().int().positive("Seleccione una categoría"),
  description: z.string().trim().min(5, "Describa la necesidad (mín. 5 caracteres)").max(2000),
  project_id: z.union([z.literal(""), z.uuid()]),   // "" = taller general
  priority: z.enum(URGENT_PRIORITIES, { message: "Seleccione el nivel de urgencia" }),
  blocks_production: z.enum(["si", "no"], { message: "Indique si bloquea la producción" }),
  panel_id: z.union([z.literal(""), z.uuid()]).optional(),
  task_id: z.union([z.literal(""), z.uuid()]).optional(),
  quantity: z.union([z.literal(""), z.coerce.number().positive()]).optional(),
  unit: opt(20), brand: opt(60), model: opt(60), part_number: opt(60),
  required_by: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional(),
  impact: opt(1000), suggested_solution: opt(1000),
  device_created_at: z.string().optional(),
});

export const urgentUpdateSchema = z.object({
  id: z.uuid(),
  status: z.enum(URGENT_STATUSES),
  comment: opt(2000),
  priority: z.union([z.literal(""), z.enum(URGENT_PRIORITIES)]).optional(),
  assigned_user_id: z.union([z.literal(""), z.uuid()]).optional(),
  assigned_area: opt(80),
  committed_date: z.string().optional(),
  solution: opt(2000),
  purchase_request_ref: opt(60),
  purchase_order_ref: opt(60),
});

export const commentSchema = z.object({ id: z.uuid(), body: z.string().trim().min(1, "Escriba un comentario").max(2000) });
