import type { ZodError } from "zod";
import type { ActionResult } from "@/types/domain";

export function zodFail(error: ZodError): ActionResult<never> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return { ok: false, error: "Revise los campos marcados", fieldErrors };
}

/** Traduce errores de PostgreSQL/PostgREST a mensajes para el usuario (sin filtrar detalles internos). */
export function dbFail(error: { message: string; code?: string } | null): ActionResult<never> {
  const msg = error?.message ?? "Error desconocido";
  if (error?.code === "42501" || /row-level security|permission denied/i.test(msg)) {
    return { ok: false, error: "No tiene permiso para realizar esta acción." };
  }
  if (error?.code === "23505") return { ok: false, error: "El registro ya existe (código duplicado)." };
  // Mensajes de negocio lanzados con RAISE EXCEPTION en las funciones SQL (en español)
  if (error?.code === "P0001") return { ok: false, error: msg };
  return { ok: false, error: "No se pudo guardar. Intente nuevamente." };
}

export function formObject(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  fd.forEach((v, k) => { if (typeof v === "string") out[k] = v; });
  return out;
}

export function emptyToNull<T extends Record<string, unknown>>(o: T): T {
  const r: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) r[k] = v === "" ? null : v;
  return r as T;
}
