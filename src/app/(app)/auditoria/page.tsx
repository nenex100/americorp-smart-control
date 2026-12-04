import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { formatDateTime } from "@/lib/format";

const IGNORED = new Set(["updated_at", "created_at"]);

function diff(oldV: Record<string, unknown> | null, newV: Record<string, unknown> | null): string {
  if (!oldV || !newV) return "";
  return Object.keys(newV).filter((k) => !IGNORED.has(k) && JSON.stringify(oldV[k]) !== JSON.stringify(newV[k]))
    .map((k) => `${k}: ${JSON.stringify(oldV[k])} → ${JSON.stringify(newV[k])}`).join("; ");
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ entidad?: string }> }) {
  await requireProfile(["jefe", "gerencia"]);
  const { entidad } = await searchParams;
  const supabase = await createClient();
  let q = supabase.from("audit_logs").select("*").order("occurred_at", { ascending: false }).limit(200);
  if (entidad) q = q.eq("entity", entidad);
  const [{ data }, { data: actors }] = await Promise.all([q, supabase.from("profiles").select("id, full_name, email")]);
  const name = new Map((actors ?? []).map((a) => [a.id, a.full_name ?? a.email]));
  const entities = ["projects", "panels", "tasks", "task_assignments", "time_entries", "progress_records", "daily_reports", "urgent_requests", "profiles", "system_settings"];
  return (
    <>
      <PageHeader title="Auditoría" subtitle="Registro inalterable de acciones críticas (últimos 200)" />
      <form className="mb-4 flex gap-2">
        <select name="entidad" defaultValue={entidad ?? ""} className="h-9 rounded-lg border border-border bg-card px-2 text-sm" aria-label="Entidad">
          <option value="">Todas las entidades</option>{entities.map((e) => <option key={e}>{e}</option>)}
        </select>
        <button className="h-9 rounded-lg border border-border bg-card px-3 text-sm">Filtrar</button>
      </form>
      {!data?.length ? <EmptyState title="Sin registros" /> : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-muted dark:bg-slate-900"><tr><th className="p-2">Fecha</th><th className="p-2">Usuario</th><th className="p-2">Entidad</th><th className="p-2">Acción</th><th className="p-2">Cambios</th></tr></thead>
            <tbody className="divide-y divide-border">
              {data.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="whitespace-nowrap p-2 text-xs">{formatDateTime(r.occurred_at)}</td>
                  <td className="p-2 text-xs">{r.actor_id ? name.get(r.actor_id) ?? r.actor_id : "Sistema"}</td>
                  <td className="p-2 font-mono text-xs">{r.entity}</td>
                  <td className="p-2 text-xs">{r.action}</td>
                  <td className="max-w-xl break-words p-2 font-mono text-[11px] text-muted">{r.action === "UPDATE" ? diff(r.old_value, r.new_value) : r.reason ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
