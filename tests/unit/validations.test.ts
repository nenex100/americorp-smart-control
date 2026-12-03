import { describe, expect, it } from "vitest";
import { manualEntrySchema } from "@/validations/jornada";
import { urgentSchema } from "@/validations/urgents";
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
  it("no permite solicitar el cargo de Jefe/administrador", () => {
    expect(onboardingSchema.safeParse({ full_name: "Juan Pérez", requested_position: "Jefe de Taller", specialty: "PLC" }).success).toBe(false);
  });
});

describe("actividades", () => {
  it("ponderación 0–100", () => {
    expect(taskSchema.safeParse({ project_id: uuid, title: "Cableado", responsible_id: uuid, priority: "media", weight: "120" }).success).toBe(false);
  });
});
