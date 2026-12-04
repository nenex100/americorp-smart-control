import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, DemoBadge, EmptyState, PageHeader } from "@/components/ui/primitives";
import { ProjectStatusBadge } from "@/components/ui/status-badges";
import { formatDate } from "@/lib/format";
import type { ProjectStatus } from "@/types/domain";

export default async function PanelsPage() {
  await requireProfile(["jefe", "supervisor", "gerencia"]);
  const supabase = await createClient();
  const { data } = await supabase.from("panels").select("id, tag, internal_code, status, is_blocked, due_date, is_demo, projects(name, internal_code)").order("due_date", { nullsFirst: false });
  const panels = (data ?? []) as unknown as { id: string; tag: string; internal_code: string; status: ProjectStatus; is_blocked: boolean; due_date: string | null; is_demo: boolean; projects: { name: string; internal_code: string } }[];
  return (
    <>
      <PageHeader title="Tableros eléctricos" subtitle={`${panels.length} tablero(s). Para crear uno, ingrese al proyecto → Tableros.`} />
      {panels.length === 0 ? <EmptyState title="Sin tableros" /> : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-muted dark:bg-slate-900"><tr><th className="p-3">TAG</th><th className="p-3">Código</th><th className="p-3">Proyecto</th><th className="p-3">Estado</th><th className="p-3">Entrega</th></tr></thead>
            <tbody className="divide-y divide-border">
              {panels.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-900">
                  <td className="p-3 font-semibold"><Link href={`/tableros/${p.id}`} className="text-accent">{p.tag}</Link> <DemoBadge show={p.is_demo} /></td>
                  <td className="p-3 font-mono text-xs">{p.internal_code}</td>
                  <td className="p-3">{p.projects.internal_code} · {p.projects.name}</td>
                  <td className="p-3"><ProjectStatusBadge s={p.status} blocked={p.is_blocked} /></td>
                  <td className="p-3">{formatDate(p.due_date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
