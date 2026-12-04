import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { AppRole, Profile } from "@/types/domain";

/** Perfil del usuario autenticado (una consulta por request). */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return null;
  const { data } = await supabase.from("profiles").select("*").eq("id", uid).maybeSingle();
  return (data as Profile | null) ?? null;
});

/** Exige usuario activo (y opcionalmente uno de los roles). Redirige según el estado. */
export async function requireProfile(roles?: AppRole[]): Promise<Profile & { role: AppRole }> {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  if (!profile.onboarding_completed) redirect("/onboarding");
  if (profile.status !== "activo" || !profile.role) redirect("/pendiente");
  if (roles && !roles.includes(profile.role)) redirect("/sin-permiso");
  return profile as Profile & { role: AppRole };
}

/** Gerencia: acceso de solo lectura (la BD además rechaza cualquier escritura). */
export function isReadOnly(role: AppRole): boolean {
  return role === "gerencia";
}

export function homeFor(role: AppRole): string {
  return role === "tecnico" || role === "practicante" ? "/inicio" : "/dashboard";
}
