import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Profile, Project, Task } from "@/types/domain";

export async function listProjects() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects")
    .select("*, clients(name), panels(count), tasks(weight, progress_approved, progress_reported, status)")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as (Project & {
    clients: { name: string } | null;
    panels: { count: number }[];
    tasks: Pick<Task, "weight" | "progress_approved" | "progress_reported" | "status">[];
  })[];
}

export async function listActiveUsers(roles?: string[]) {
  const supabase = await createClient();
  let q = supabase.from("profiles").select("id, full_name, email, role, specialty").eq("status", "activo").order("full_name");
  if (roles) q = q.in("role", roles);
  const { data } = await q;
  return (data ?? []) as Pick<Profile, "id" | "full_name" | "email" | "role" | "specialty">[];
}

export async function listStages() {
  const supabase = await createClient();
  const { data } = await supabase.from("production_stages").select("id, name").eq("is_active", true).order("sort_order");
  return (data ?? []) as { id: number; name: string }[];
}
