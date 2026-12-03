"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { dbFail, emptyToNull, formObject, zodFail } from "@/lib/action-utils";
import { memberSchema, panelSchema, projectSchema, projectStatusSchema, taskSchema, taskStatusSchema } from "@/validations/projects";
import type { ActionResult } from "@/types/domain";

export async function createProject(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireProfile(["jefe"]);
  const parsed = projectSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { client_name, ...rest } = parsed.data;
  let client_id: string | null = null;
  if (client_name) {
    const { data: existing } = await supabase.from("clients").select("id").ilike("name", client_name).maybeSingle();
    if (existing) client_id = existing.id;
    else {
      const { data: created, error } = await supabase.from("clients").insert({ name: client_name }).select("id").single();
      if (error) return dbFail(error);
      client_id = created.id;
    }
  }
  const { data, error } = await supabase.from("projects").insert(emptyToNull({ ...rest, client_id })).select("id").single();
  if (error) return dbFail(error);
  if (rest.supervisor_id) await supabase.from("project_members").insert({ project_id: data.id, user_id: rest.supervisor_id });
  revalidatePath("/proyectos");
  redirect(`/proyectos/${data.id}`);
}

export async function updateProjectStatus(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireProfile(["jefe"]);
  const parsed = projectStatusSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const blocked = d.is_blocked === "on";
  if (blocked && !d.blocked_reason) return { ok: false, error: "Indique el motivo del bloqueo" };
  const supabase = await createClient();
  const { error } = await supabase.from("projects").update({
    status: d.status, is_blocked: blocked, blocked_reason: blocked ? d.blocked_reason : null,
    planned_progress: d.planned_progress,
  }).eq("id", d.project_id);
  if (error) return dbFail(error);
  revalidatePath(`/proyectos/${d.project_id}`);
  return { ok: true, message: "Proyecto actualizado" };
}

export async function createPanel(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireProfile(["jefe"]);
  const parsed = panelSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.from("panels").insert(emptyToNull(parsed.data)).select("id").single();
  if (error) return dbFail(error);
  revalidatePath(`/proyectos/${parsed.data.project_id}`);
  redirect(`/tableros/${data.id}`);
}

export async function createTask(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireProfile(["jefe", "supervisor"]);
  const raw = { ...formObject(fd), support_ids: fd.getAll("support_ids").filter((v) => v !== "") };
  const parsed = taskSchema.safeParse(raw);
  if (!parsed.success) return zodFail(parsed.error);
  const { support_ids, requires_supervision, ...task } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks")
    .insert(emptyToNull({ ...task, requires_supervision: requires_supervision === "on" }))
    .select("id").single();
  if (error) return dbFail(error);
  const support = support_ids.filter((id) => id !== task.responsible_id);
  if (support.length) {
    const { error: e2 } = await supabase.from("task_assignments")
      .insert(support.map((user_id) => ({ task_id: data.id, user_id, role: "apoyo" })));
    if (e2) return dbFail(e2);
  }
  revalidatePath(`/proyectos/${task.project_id}`);
  return { ok: true, message: "Actividad creada y asignada" };
}

export async function addMember(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireProfile(["jefe", "supervisor"]);
  const parsed = memberSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("project_members").upsert(parsed.data, { ignoreDuplicates: true });
  if (error) return dbFail(error);
  revalidatePath(`/proyectos/${parsed.data.project_id}`);
  return { ok: true, message: "Personal agregado" };
}

/** Kanban: cambia el estado de una actividad mediante la RPC set_task_status (reglas en la BD). */
export async function setTaskStatus(input: { task_id: string; status: string; cause?: string }, projectId: string): Promise<ActionResult> {
  await requireProfile(["jefe", "supervisor"]);
  const parsed = taskStatusSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_task_status", { p_task: parsed.data.task_id, p_status: parsed.data.status, p_cause: parsed.data.cause ?? null });
  if (error) return dbFail(error);
  revalidatePath(`/proyectos/${projectId}`);
  return { ok: true, message: "Estado actualizado" };
}
