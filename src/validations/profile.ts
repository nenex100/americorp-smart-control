import { z } from "zod";

export const onboardingSchema = z.object({
  full_name: z.string().trim().min(5, "Ingrese nombres y apellidos").max(120),
  requested_position: z.enum(["Jefe de Taller", "Gerencia", "Supervisor", "Técnico", "Practicante", "Otro"], { message: "Seleccione un cargo" }),
  specialty: z.string().trim().min(2, "Indique su especialidad").max(80),
  phone: z.string().trim().max(20).regex(/^[0-9+\s-]*$/, "Solo números").optional().or(z.literal("")),
});
export type OnboardingInput = z.infer<typeof onboardingSchema>;

export const approveUserSchema = z.object({
  user_id: z.uuid(),
  role: z.enum(["jefe", "gerencia", "supervisor", "tecnico", "practicante"]),
  status: z.enum(["activo", "suspendido", "desactivado"]),
});

const email = z.string().trim().toLowerCase().email("Correo no válido").max(160);
export const passwordSignInSchema = z.object({
  email,
  password: z.string().min(1, "Ingrese su contraseña").max(72),
});
export const passwordSignUpSchema = z.object({
  full_name: z.string().trim().min(5, "Ingrese nombres y apellidos").max(120),
  email,
  password: z.string().min(8, "Mínimo 8 caracteres").max(72, "Máximo 72 caracteres")
    .regex(/[A-Za-z]/, "Debe incluir letras").regex(/[0-9]/, "Debe incluir números"),
  password_confirm: z.string(),
}).refine((d) => d.password === d.password_confirm, { message: "Las contraseñas no coinciden", path: ["password_confirm"] });
