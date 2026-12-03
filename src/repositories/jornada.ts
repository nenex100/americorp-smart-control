import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ApprovalStatus, HourType, PriorityLevel, TaskStatus } from "@/types/domain";

export interface MyTask {
  id: string; title: string; status: TaskStatus; priority: PriorityLevel; estimated_hours: number | null;
  planned_start: string | null; planned_end: string | null; progress_reported: number; progress_approved: number;
  project_id: string; panel_id: string | null; description: string | null; planned_quantity: number | null; unit: string | null;
  projects: { name: string; internal_code: string }; panels: { tag: string } | null; production_stages: { name: string } | null;
}
export interface MyEntry {
  id: string; task_id: string | null; hour_type: HourType; source: "tiempo_real" | "manual"; started_at: string; ended_at: string | null;
  is_overtime: boolean; notes: string | null; hours: number; report_status: ApprovalStatus;
}

export async function loadJornada(userId: string, date: string) {
  const supabase = await createClient();
  const [tasks, entries, report, allOpen, progress] = await Promise.all([
    supabase.from("tasks")
      .select("id, title, status, priority, estimated_hours, planned_start, planned_end, progress_reported, progress_approved, project_id, panel_id, description, planned_quantity, unit, projects(name, internal_code), panels(tag), production_stages(name), task_assignments!inner(user_id)")
      .eq("task_assignments.user_id", userId).not("status", "eq", "cancelada").order("priority", { ascending: false }).order("planned_end", { nullsFirst: false }),
    supabase.from("v_time_entries").select("id, task_id, hour_type, source, started_at, ended_at, is_overtime, notes, hours, report_status")
      .eq("user_id", userId).eq("report_date", date).order("started_at"),
    supabase.from("daily_reports").select("*").eq("user_id", userId).eq("report_date", date).maybeSingle(),
    supabase.from("time_entries").select("id, task_id, started_at").eq("user_id", userId).is("ended_at", null).maybeSingle(),
    supabase.from("progress_records").select("id, task_id, reported_progress, executed_quantity, note, created_at, daily_reports!inner(report_date)")
      .eq("user_id", userId).eq("daily_reports.report_date", date),
  ]);
  return {
    tasks: (tasks.data ?? []) as unknown as MyTask[],
    entries: (entries.data ?? []) as MyEntry[],
    report: report.data as null | { id: string; status: ApprovalStatus; summary: string | null; pending_items: string | null; missing_materials: string | null; observations: string | null; last_comment: string | null },
    open: allOpen.data as null | { id: string; task_id: string | null; started_at: string },
    progress: (progress.data ?? []) as { id: string; task_id: string; reported_progress: number; executed_quantity: number | null; note: string | null; created_at: string }[],
  };
}
