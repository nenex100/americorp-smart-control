import Link from "next/link";
import { Plus } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { listProjects } from "@/repositories/projects";
import { buttonClass, Card, DemoBadge, EmptyState, PageHeader, Progress } from "@/components/ui/primitives";
import { PriorityBadge, ProjectStatusBadge } from "@/components/ui/status-badges";
import { formatDate, formatPercent } from "@/lib/format";
import { weightedProgress } from "@/lib/metrics";

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const profile = await requireProfile(["jefe", "supervisor", "gerencia"]);
  const { q } = await searchParams;
  let projects = await listProjects();
  if (q) {
    const s = q.toLowerCase();
    projects = projects.filter((p) => [p.name, p.internal_code, p.sap_code, p.clients?.name].some((v) => v?.toLowerCase().includes(s)));
  }
  return (
    <>
      <PageHeader title={profile.role === "jefe" ? "Proyectos" : "Proyectos asignados"}
        subtitle={`${projects.length} proyecto(s)`}
        actions={profile.role === "jefe" && <Link href="/proyectos/nuevo" className={buttonClass()}><Plus className="size-4" /> Nuevo proyecto</Link>} />
      <form className="mb-4"><input name="q" defaultValue={q} placeholder="Buscar por nombre, código, SAP o cliente…" className="h-10 w-full max-w-md rounded-lg border border-border bg-card px-3 text-sm" /></form>
      {projects.length === 0 ? (
        <EmptyState title="Sin proyectos" description={profile.role === "jefe" ? "Cree el primer proyecto del taller." : "No tiene proyectos asignados."} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => {
            const prog = weightedProgress(p.tasks.map((t) => ({ weight: t.weight, progress: Number(t.progress_approved) })));
            const late = p.contract_due_date && p.contract_due_date < new Date().toISOString().slice(0, 10) && !["despachado", "finalizado"].includes(p.status);
            return (
              <Link key={p.id} href={`/proyectos/${p.id}`}>
                <Card className="h-full transition-shadow hover:shadow-md">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted">{p.internal_code}{p.sap_code ? ` · SAP ${p.sap_code}` : ""}</span>
                    <DemoBadge show={p.is_demo} />
                  </div>
                  <h3 className="font-semibold">{p.name}</h3>
                  <p className="text-sm text-muted">{p.clients?.name ?? "Cliente NO INDICADO"}</p>
                  <div className="my-3 flex flex-wrap gap-1"><ProjectStatusBadge s={p.status} blocked={p.is_blocked} /><PriorityBadge p={p.priority} /></div>
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between"><span className="text-muted">Avance aprobado</span><span className="tabular font-medium">{formatPercent(prog.value)}</span></div>
                    <Progress value={prog.value ?? 0} tone="green" />
                    <div className="flex justify-between text-xs text-muted">
                      <span>Planificado: {formatPercent(Number(p.planned_progress))}</span>
                      <span>{p.panels[0]?.count ?? 0} tablero(s)</span>
                    </div>
                    <div className={`text-xs ${late ? "font-semibold text-red-600" : "text-muted"}`}>
                      Entrega contractual: {formatDate(p.contract_due_date)} {late && "· RETRASADO"}
                    </div>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
