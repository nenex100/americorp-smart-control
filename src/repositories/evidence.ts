import "server-only";
import { createClient } from "@/lib/supabase/server";

export interface EvidenceRow {
  id: string; processed_path: string | null; original_path: string; capture_mode: string; received_at: string;
  device_taken_at: string | null; caption: string | null; task_id: string | null; uploaded_by: string;
  profiles: { full_name: string | null } | null; tasks: { title: string } | null; panels: { tag: string } | null;
  url?: string;
}

/** Lista evidencias visibles (RLS) y genera URLs firmadas temporales (10 min). */
export async function listEvidence(filter: { project_id?: string; panel_id?: string; task_id?: string; uploaded_by?: string; urgent_request_id?: string }, limit = 48) {
  const supabase = await createClient();
  let q = supabase.from("evidence_files")
    .select("id, processed_path, original_path, capture_mode, received_at, device_taken_at, caption, task_id, uploaded_by, profiles:uploaded_by(full_name), tasks(title), panels(tag)")
    .eq("kind", "foto").order("received_at", { ascending: false }).limit(limit);
  for (const [k, v] of Object.entries(filter)) if (v) q = q.eq(k, v);
  const { data } = await q;
  const rows = (data ?? []) as unknown as EvidenceRow[];
  const paths = rows.map((r) => r.processed_path ?? r.original_path);
  if (paths.length) {
    const { data: signed } = await supabase.storage.from("evidence").createSignedUrls(paths, 600);
    signed?.forEach((s, i) => { rows[i].url = s.signedUrl ?? undefined; });
  }
  return rows;
}
