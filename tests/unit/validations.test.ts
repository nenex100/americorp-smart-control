import { describe, expect, it } from "vitest";
import { manualEntrySchema } from "@/validations/jornada";
import { urgentSchema } from "@/validations/urgents";
import { passwordSignInSchema, passwordSignUpSchema } from "@/validations/profile";
import { onboardingSchema } from "@/validations/profile";
import { taskSchema } from "@/validations/projects";

const uuid = "11111111-1111-4111-8111-111111111111";

describe("registro manual", () => {
  const base = { client_id: uuid, date: "2026-12-03", task_id: uuid, start: "08:30", end: "10:00", hour_type: "productiva" };
  it("válido", () => expect(manualEntrySchema.safeParse(base).success).toBe(true));
  it("fin anterior al inicio", () => expect(manualEntrySchema.safeParse({ ...base, end: "08:00" }).success).toBe(false));
  it("horas productivas exigen actividad", () => expect(manualEntrySchema.safeParse({ ...base, task_id: "" }).success).toBe(false));
  it("capacitación sin actividad es válida", () => expect(manualEntrySchema.safeParse({ ...base, task_id: "", hour_type: "capacitacion" }).success).toBe(true));
});

describe("urgentes: campos obligatorios", () => {
  const base = { client_id: uuid, category_id: "3", description: "Faltan terminales", project_id: "", priority: "P1", blocks_production: "si" };
  it("válido con taller general", () => expect(urgentSchema.safeParse(base).success).toBe(true));
  it("exige prioridad", () => expect(urgentSchema.safeParse({ ...base, priority: "" }).success).toBe(false));
  it("exige indicación de bloqueo", () => expect(urgentSchema.safeParse({ ...base, blocks_production: "" }).success).toBe(false));
  it("exige descripción", () => expect(urgentSchema.safeParse({ ...base, description: "x" }).success).toBe(false));
});

describe("registro de usuario", () => {
  it("permite solicitar Jefe de Taller o Gerencia (el rol lo otorga el Jefe y la BD exige correo corporativo verificado)", () => {
    expect(onboardingSchema.safeParse({ full_name: "Juan Pérez", requested_position: "Jefe de Taller", specialty: "PLC" }).success).toBe(true);
    expect(onboardingSchema.safeParse({ full_name: "Ana Torres", requested_position: "Gerencia", specialty: "Gestión" }).success).toBe(true);
  });
  it("rechaza cargos fuera de la lista", () => {
    expect(onboardingSchema.safeParse({ full_name: "Juan Pérez", requested_position: "Administrador", specialty: "PLC" }).success).toBe(false);
  });
});

describe("actividades", () => {
  it("ponderación 0–100", () => {
    expect(taskSchema.safeParse({ project_id: uuid, title: "Cableado", responsible_id: uuid, priority: "media", weight: "120" }).success).toBe(false);
  });
});

describe("registro con correo y contraseña", () => {
  const ok = { full_name: "Juan Pérez Rojas", email: " Juan@Correo.PE ", password: "taller2026", password_confirm: "taller2026" };
  it("acepta datos válidos y normaliza el correo", () => {
    const r = passwordSignUpSchema.safeParse(ok);
    expect(r.success && r.data.email).toBe("juan@correo.pe");
  });
  it("exige 8 caracteres con letras y números", () => {
    expect(passwordSignUpSchema.safeParse({ ...ok, password: "corta1", password_confirm: "corta1" }).success).toBe(false);
    expect(passwordSignUpSchema.safeParse({ ...ok, password: "soloLetras", password_confirm: "soloLetras" }).success).toBe(false);
    expect(passwordSignUpSchema.safeParse({ ...ok, password: "12345678", password_confirm: "12345678" }).success).toBe(false);
  });
  it("las contraseñas deben coincidir", () => {
    const r = passwordSignUpSchema.safeParse({ ...ok, password_confirm: "otra2026x" });
    expect(r.success).toBe(false);
    expect(!r.success && r.error.issues[0].path).toEqual(["password_confirm"]);
  });
  it("ingreso exige correo válido y contraseña", () => {
    expect(passwordSignInSchema.safeParse({ email: "no-es-correo", password: "x" }).success).toBe(false);
    expect(passwordSignInSchema.safeParse({ email: "a@b.pe", password: "" }).success).toBe(false);
  });
});
