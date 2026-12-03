"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile, requireProfile } from "@/lib/auth";
import { onboardingSchema, approveUserSchema } from "@/validations/profile";
import { dbFail, formObject, zodFail } from "@/lib/action-utils";
import type { ActionResult } from "@/types/domain";

export async function completeOnboarding(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  const parsed = onboardingSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  // Solo datos personales: rol y estado los define el Jefe de Taller (protegido por trigger + RLS)
  const { error } = await supabase.from("profiles").update({
    full_name: parsed.data.full_name,
    requested_position: parsed.data.requested_position,
    specialty: parsed.data.specialty,
    phone: parsed.data.phone || null,
    onboarding_completed: true,
  }).eq("id", profile.id);
  if (error) return dbFail(error);
  redirect("/");
}

export async function updateUserAccess(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireProfile(["jefe"]);
  const parsed = approveUserSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const patch: Record<string, unknown> = { role: parsed.data.role, status: parsed.data.status };
  if (parsed.data.status === "activo") {
    patch.approved_by = claims?.claims?.sub;
    patch.approved_at = new Date().toISOString();
  }
  const { error } = await supabase.from("profiles").update(patch).eq("id", parsed.data.user_id);
  if (error) return dbFail(error);
  revalidatePath("/usuarios");
  return { ok: true, message: "Acceso actualizado" };
}
