import { z } from "zod";

export const onboardingSchema = z.object({
  full_name: z.string().trim().min(5, "Ingrese nombres y apellidos").max(120),
  requested_position: z.enum(["Supervisor", "Técnico", "Practicante", "Otro"], { message: "Seleccione un cargo" }),
  specialty: z.string().trim().min(2, "Indique su especialidad").max(80),
  phone: z.string().trim().max(20).regex(/^[0-9+\s-]*$/, "Solo números").optional().or(z.literal("")),
});
export type OnboardingInput = z.infer<typeof onboardingSchema>;

export const approveUserSchema = z.object({
  user_id: z.uuid(),
  role: z.enum(["jefe", "supervisor", "tecnico", "practicante"]),
  status: z.enum(["activo", "suspendido", "desactivado"]),
});
