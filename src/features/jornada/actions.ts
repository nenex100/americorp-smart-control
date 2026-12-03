"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { dbFail, formObject, zodFail } from "@/lib/action-utils";
import { limaLocalToISO } from "@/lib/format";
import { finishSchema, manualEntrySchema, progressSchema, startSchema, submitReportSchema } from "@/validations/jornada";
import type { ActionResult } from "@/types/domain";

function done(message: string): ActionResult {
  revalidatePath("/jornada");
  revalidatePath("/inicio");
  return { ok: true, message };
}

export async function startTask(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireProfile();
  const parsed = startSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("start_task", { p_task: parsed.data.task_id, p_client_id: parsed.data.client_id, p_hour_type: parsed.data.hour_type });
  return error ? dbFail(error) : done("Actividad iniciada");
}

export async function pauseTask(): Promise<ActionResult> {
  await requireProfile();
  const supabase = await createClient();
  const { error } = await supabase.rpc("pause_current_task", { p_notes: null });
  return error ? dbFail(error) : done("Actividad pausada");
}

export async function reportProgress(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireProfile();
  const parsed = progressSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("report_progress", {
    p_task: d.task_id, p_progress: d.progress, p_quantity: d.quantity === "" || d.quantity === undefined ? null : d.quantity,
    p_note: d.note || null, p_client_id: d.client_id,
  });
  return error ? dbFail(error) : done("Avance registrado (pendiente de aprobación)");
}

export async function finishTask(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireProfile();
  const parsed = finishSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("finish_task", { p_task: parsed.data.task_id, p_note: parsed.data.note || null, p_client_id: parsed.data.client_id });
  return error ? dbFail(error) : done("Actividad finalizada");
}

export async function addManualEntry(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireProfile();
  const parsed = manualEntrySchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_manual_time_entry", {
    p_task: d.task_id || null, p_started: limaLocalToISO(d.date, d.start), p_ended: limaLocalToISO(d.date, d.end),
    p_hour_type: d.hour_type, p_is_overtime: d.is_overtime === "on", p_notes: d.notes || null, p_client_id: d.client_id,
  });
  return error ? dbFail(error) : done("Horas registradas");
}

export async function deleteManualEntry(entryId: string): Promise<ActionResult> {
  await requireProfile();
  const supabase = await createClient();
  const { error, count } = await supabase.from("time_entries").delete({ count: "exact" }).eq("id", entryId).eq("source", "manual");
  if (error) return dbFail(error);
  if (!count) return { ok: false, error: "No se pudo eliminar (registro enviado o no autorizado)" };
  return done("Registro eliminado");
}

export async function submitDailyReport(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireProfile();
  const parsed = submitReportSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_daily_report", {
    p_date: d.date, p_summary: d.summary, p_pending: d.pending || null, p_missing: d.missing || null, p_observations: d.observations || null,
  });
  return error ? dbFail(error) : done("Reporte enviado para aprobación");
}
