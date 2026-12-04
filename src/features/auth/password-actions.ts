"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { formObject, zodFail } from "@/lib/action-utils";
import { passwordSignInSchema, passwordSignUpSchema } from "@/validations/profile";
import type { ActionResult } from "@/types/domain";

/** Traduce los errores de Supabase Auth a mensajes claros (sin revelar si un correo existe al ingresar). */
function authMessage(e: { code?: string; message: string }): string {
  const c = e.code ?? "";
  if (c === "invalid_credentials" || /invalid login credentials/i.test(e.message)) return "Correo o contraseña incorrectos.";
  if (c === "email_not_confirmed" || /email not confirmed/i.test(e.message)) return "Debe confirmar su correo antes de ingresar (revise su bandeja de entrada y spam).";
  if (c === "user_already_exists" || c === "email_exists" || /already registered/i.test(e.message)) return "Ya existe una cuenta con ese correo. Ingrese con su contraseña o con Google.";
  if (c === "weak_password") return "La contraseña es demasiado débil. Use al menos 8 caracteres con letras y números.";
  if (c === "over_request_rate_limit" || c === "over_email_send_rate_limit" || /rate limit/i.test(e.message)) return "Demasiados intentos. Espere unos minutos e intente nuevamente.";
  if (c === "signup_disabled") return "El registro de cuentas nuevas está desactivado.";
  if (c === "email_address_invalid") return "Ese correo no es aceptado. Use otro correo.";
  return "No se pudo completar la operación. Intente nuevamente.";
}

export async function signInWithPassword(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = passwordSignInSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { ok: false, error: authMessage(error) };
  redirect("/");
}

export async function signUpWithPassword(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = passwordSignUpSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const { email, password, full_name } = parsed.data;
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email, password,
    options: { data: { full_name }, emailRedirectTo: `${origin}/auth/callback` },
  });
  if (error) return { ok: false, error: authMessage(error) };
  // Con «Confirm email» desactivado Supabase devuelve la sesión: continúa al registro de datos.
  if (data.session) redirect("/");
  // Supabase no revela si el correo ya existía: en ese caso tampoco llega una identidad nueva.
  if (data.user && data.user.identities?.length === 0) return { ok: false, error: authMessage({ code: "user_already_exists", message: "" }) };
  return { ok: true, message: "Cuenta creada. Revise su correo (y la carpeta de spam) para confirmarla; luego ingrese con su contraseña." };
}
