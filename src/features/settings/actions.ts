"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { dbFail, zodFail } from "@/lib/action-utils";
import type { ActionResult } from "@/types/domain";

export async function saveApprovalSetting(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireProfile(["jefe"]);
  const supabase = await createClient();
  const { error } = await supabase.from("system_settings").update({ value: fd.get("require") === "on" }).eq("key", "approval.require_supervisor_review");
  if (error) return dbFail(error);
  revalidatePath("/configuracion");
  return { ok: true, message: "Configuración guardada" };
}

const slaSchema = z.object({ priority: z.enum(["P1", "P2", "P3", "P4"]), first: z.coerce.number().int().min(1).max(10080), resolution: z.coerce.number().int().min(1).max(43200) });
export async function saveSla(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireProfile(["jefe"]);
  const parsed = slaSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("sla_policies").update({ first_response_minutes: parsed.data.first, resolution_minutes: parsed.data.resolution }).eq("priority", parsed.data.priority);
  if (error) return dbFail(error);
  revalidatePath("/configuracion");
  return { ok: true, message: `SLA ${parsed.data.priority} actualizado (aplica a nuevos urgentes)` };
}

export async function addCategory(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireProfile(["jefe"]);
  const parsed = z.object({ name: z.string().trim().min(3).max(60), is_safety: z.enum(["on"]).optional() }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("request_categories").insert({ name: parsed.data.name, is_safety: parsed.data.is_safety === "on", sort_order: 90 });
  if (error) return dbFail(error);
  revalidatePath("/configuracion");
  return { ok: true, message: "Categoría creada" };
}
