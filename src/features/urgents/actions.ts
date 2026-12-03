"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { dbFail, formObject, zodFail } from "@/lib/action-utils";
import { commentSchema, urgentSchema, urgentUpdateSchema } from "@/validations/urgents";
import type { ActionResult } from "@/types/domain";

const n = (v: string | number | undefined | null) => (v === "" || v === undefined ? null : v);

export async function createUrgent(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireProfile();
  const parsed = urgentSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_urgent_request", {
    p_client_id: d.client_id, p_category: d.category_id, p_description: d.description, p_project: n(d.project_id),
    p_priority: d.priority, p_blocks: d.blocks_production === "si", p_panel: n(d.panel_id), p_task: n(d.task_id),
    p_quantity: n(d.quantity), p_unit: n(d.unit), p_brand: n(d.brand), p_model: n(d.model), p_part: n(d.part_number),
    p_required_by: n(d.required_by), p_impact: n(d.impact), p_suggested: n(d.suggested_solution),
    p_device_created_at: d.device_created_at ? new Date(d.device_created_at).toISOString() : null,
  });
  if (error) return dbFail(error);
  revalidatePath("/urgentes");
  redirect(`/urgentes/${data}?creado=1`);
}

export async function updateUrgent(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireProfile();
  const parsed = urgentUpdateSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_urgent_request", {
    p_id: d.id, p_status: d.status, p_comment: n(d.comment), p_priority: n(d.priority), p_assigned_user: n(d.assigned_user_id),
    p_assigned_area: n(d.assigned_area),
    p_committed: d.committed_date ? new Date(`${d.committed_date}:00-05:00`).toISOString() : null,
    p_solution: n(d.solution), p_pr_ref: n(d.purchase_request_ref), p_po_ref: n(d.purchase_order_ref),
  });
  if (error) return dbFail(error);
  revalidatePath(`/urgentes/${d.id}`);
  revalidatePath("/urgentes");
  return { ok: true, message: "Requerimiento actualizado" };
}

export async function addComment(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireProfile();
  const parsed = commentSchema.safeParse(formObject(fd));
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_urgent_comment", { p_id: parsed.data.id, p_body: parsed.data.body });
  if (error) return dbFail(error);
  revalidatePath(`/urgentes/${parsed.data.id}`);
  return { ok: true };
}
