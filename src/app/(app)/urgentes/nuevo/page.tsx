import { redirect } from "next/navigation";
import { isReadOnly, requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui/primitives";
import { UrgentForm } from "@/features/urgents/urgent-form";

export const metadata = { title: "Reportar urgente" };

export default async function NewUrgentPage({ searchParams }: { searchParams: Promise<{ proyecto?: string; tarea?: string; tablero?: string }> }) {
  const profile = await requireProfile();
  if (isReadOnly(profile.role)) redirect("/sin-permiso");
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: categories }, { data: sla }, { data: projects }, { data: tasks }] = await Promise.all([
    supabase.from("request_categories").select("id, name, is_safety").eq("is_active", true).order("sort_order"),
    supabase.from("sla_policies").select("priority, label, description, first_response_minutes").order("priority"),
    supabase.from("projects").select("id, name, internal_code").not("status", "in", "(finalizado,despachado)").order("internal_code"),
    profile.role === "tecnico" || profile.role === "practicante"
      ? supabase.from("tasks").select("id, title, project_id, panel_id, panels(tag), task_assignments!inner(user_id)").eq("task_assignments.user_id", profile.id).neq("status", "cancelada")
      : supabase.from("tasks").select("id, title, project_id, panel_id, panels(tag)").neq("status", "cancelada"),
  ]);
  const t = ((tasks ?? []) as unknown as { id: string; title: string; project_id: string; panel_id: string | null; panels: { tag: string } | null }[])
    .map((x) => ({ id: x.id, title: x.title, project_id: x.project_id, panel_id: x.panel_id, tag: x.panels?.tag ?? null }));
  return (
    <>
      <PageHeader title="Reportar urgente" subtitle="Complete los 5 pasos. El Jefe de Taller recibirá la alerta de inmediato." />
      <Card className="max-w-3xl">
        <UrgentForm categories={categories ?? []} sla={sla ?? []} projects={projects ?? []} tasks={t}
          defaults={{ project: sp.proyecto, task: sp.tarea, panel: sp.tablero }} />
      </Card>
    </>
  );
}
