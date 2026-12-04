import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/repositories/fetch-all";
import { Badge, buttonClass, Card, CardTitle, EmptyState, inputClass, PageHeader } from "@/components/ui/primitives";
import { UrgentPriorityBadge, UrgentStatusBadge } from "@/components/ui/status-badges";
import { ParetoChart } from "@/features/dashboard/charts";
import { formatDate, formatDateTime, formatHours, formatPercent, limaDateISO } from "@/lib/format";
import { pareto } from "@/lib/metrics";
import { requestTime, slaState } from "@/lib/time";
import { cn } from "@/lib/cn";
import type { UrgentPriority, UrgentStatus } from "@/types/domain";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f-]{36}$/i;
const H = 3_600_000;

type Constraint = {
  id: string; cause: string; started_at: string; resolved_at: string | null;
  urgent: { id: string; code: string; priority: UrgentPriority; status: UrgentStatus } | null;
  projects: { internal_code: string } | null; panels: { tag: string } | null; tasks: { title: string } | null;
};

export default async function RestrictionsPage({ searchParams }: { searchParams: Promise<{ desde?: string; hasta?: string; proyecto?: string; medida?: string }> }) {
  await requireProfile(["jefe", "supervisor", "gerencia"]);
  const sp = await searchParams;
  const today = limaDateISO();
  const hasta = sp.hasta && DATE_RE.test(sp.hasta) ? sp.hasta : today;
  const desde = sp.desde && DATE_RE.test(sp.desde) ? sp.desde : limaDateISO(new Date(Date.parse(`${hasta}T12:00:00-05:00`) - 29 * 86_400_000));
  const proyecto = sp.proyecto && UUID_RE.test(sp.proyecto) ? sp.proyecto : null;
  const medida = sp.medida === "horas" ? "horas" : "eventos";
  const from = `${desde}T00:00:00-05:00`;
  const to = `${hasta}T23:59:59.999-05:00`;
  const now = requestTime();
  const supabase = await createClient();

  const sel = "id, cause, started_at, resolved_at, urgent:urgent_request_id(id, code, priority, status), projects(internal_code), panels(tag), tasks(title)";
  const [inPeriod, open, urgents, waiting, projects] = await Promise.all([
    fetchAll<Constraint>((a, b) => { let q = supabase.from("work_constraints").select(sel).gte("started_at", from).lte("started_at", to).order("started_at"); if (proyecto) q = q.eq("project_id", proyecto); return q.range(a, b); }),
    fetchAll<Constraint>((a, b) => { let q = supabase.from("work_constraints").select(sel).is("resolved_at", null).order("started_at"); if (proyecto) q = q.eq("project_id", proyecto); return q.range(a, b); }),
    fetchAll<{ priority: UrgentPriority; blocks_production: boolean; first_response_due: string; first_response_at: string | null; created_at: string; solved_at: string | null; request_categories: { name: string } | null }>((a, b) => {
      let q = supabase.from("urgent_requests").select("priority, blocks_production, first_response_due, first_response_at, created_at, solved_at, request_categories(name)").gte("created_at", from).lte("created_at", to);
      if (proyecto) q = q.eq("project_id", proyecto); return q.range(a, b);
    }),
    fetchAll<{ hours: number; projects: { internal_code: string } | null }>((a, b) => {
      let q = supabase.from("v_time_entries").select("hours, projects(internal_code)").eq("hour_type", "espera").eq("report_status", "aprobado").gte("report_date", desde).lte("report_date", hasta);
      if (proyecto) q = q.eq("project_id", proyecto); return q.range(a, b);
    }),
    supabase.from("projects").select("id, internal_code, name").order("internal_code").then((r) => (r.data ?? []) as { id: string; internal_code: string; name: string }[]),
  ]);

  // Duración dentro del periodo (una restricción abierta corre hasta ahora o hasta el fin del periodo).
  const periodEnd = Math.min(now, Date.parse(to));
  const durationH = (c: Constraint) => Math.max(0, (Math.min(c.resolved_at ? Date.parse(c.resolved_at) : now, periodEnd) - Date.parse(c.started_at)) / H);
  const rows = pareto(inPeriod.map((c) => ({ key: c.cause, value: medida === "horas" ? durationH(c) : 1 })));
  const chart = rows.map((r) => ({ causa: r.key, valor: r.value, acumulado: r.cumPct }));
  const resolved = inPeriod.filter((c) => c.resolved_at);
  const avgResolveH = resolved.length ? resolved.reduce((a, c) => a + (Date.parse(c.resolved_at!) - Date.parse(c.started_at)) / H, 0) / resolved.length : null;
  const waitTotal = waiting.reduce((a, w) => a + Number(w.hours), 0);
  const waitByProject = [...waiting.reduce((m, w) => m.set(w.projects?.internal_code ?? "Sin proyecto", (m.get(w.projects?.internal_code ?? "Sin proyecto") ?? 0) + Number(w.hours)), new Map<string, number>())].sort((a, b) => b[1] - a[1]);

  // Urgentes por categoría: volumen, bloqueos y cumplimiento de la 1.ª respuesta.
  const byCat = new Map<string, { n: number; blocking: number; answered: number; onTime: number; minutes: number }>();
  for (const u of urgents) {
    const k = u.request_categories?.name ?? "NO INDICADO";
    const e = byCat.get(k) ?? { n: 0, blocking: 0, answered: 0, onTime: 0, minutes: 0 };
    e.n++; if (u.blocks_production) e.blocking++;
    if (u.first_response_at) { e.answered++; e.minutes += (Date.parse(u.first_response_at) - Date.parse(u.created_at)) / 60_000; if (slaState(u.first_response_due, u.first_response_at, now) === "cumplido") e.onTime++; }
    byCat.set(k, e);
  }
  const cats = [...byCat].sort((a, b) => b[1].n - a[1].n);

  const qs = (extra: Record<string, string>) => new URLSearchParams({ desde, hasta, medida, ...(proyecto ? { proyecto } : {}), ...extra }).toString();

  return (
    <>
      <PageHeader title="Restricciones de producción" subtitle={`Del ${formatDate(desde)} al ${formatDate(hasta)} · Bloqueos de actividades (manuales y por urgentes), horas de espera aprobadas y urgentes por causa`} />
      <form className="mb-4 flex flex-wrap items-end gap-2">
        <label className="text-xs text-muted">Desde<input type="date" name="desde" defaultValue={desde} className={cn(inputClass, "mt-1 h-9")} /></label>
        <label className="text-xs text-muted">Hasta<input type="date" name="hasta" defaultValue={hasta} className={cn(inputClass, "mt-1 h-9")} /></label>
        <label className="text-xs text-muted">Proyecto
          <select name="proyecto" defaultValue={proyecto ?? ""} className={cn(inputClass, "mt-1 h-9")}>
            <option value="">Todos</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.internal_code} · {p.name}</option>)}
          </select>
        </label>
        <input type="hidden" name="medida" value={medida} />
        <button className={buttonClass("secondary", "sm")}>Aplicar</button>
      </form>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          ["Restricciones en el periodo", String(inPeriod.length)],
          ["Abiertas ahora", String(open.length)],
          ["Horas bloqueadas (periodo)", formatHours(inPeriod.reduce((a, c) => a + durationH(c), 0))],
          ["Tiempo medio de liberación", avgResolveH === null ? "N/D" : formatHours(avgResolveH)],
          ["HH de espera aprobadas", formatHours(waitTotal)],
        ].map(([l, v]) => <Card key={l} className="p-3"><p className="text-xs text-muted">{l}</p><p className="tabular mt-1 text-2xl font-semibold">{v}</p></Card>)}
      </div>

      <Card className="mt-4">
        <CardTitle action={
          <div className="flex gap-1">
            {[["eventos", "N.º de eventos"], ["horas", "Horas bloqueadas"]].map(([k, l]) =>
              <Link key={k} href={`?${qs({ medida: k })}`} className={cn("rounded-full px-3 py-1 text-xs", medida === k ? "bg-accent text-white" : "bg-card text-muted ring-1 ring-border")}>{l}</Link>)}
          </div>}>Pareto de causas</CardTitle>
        <ParetoChart data={chart} unit={medida === "horas" ? "h" : "eventos"} />
        {rows.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-muted"><tr><th className="py-1 pr-3">Causa</th><th className="py-1 pr-3 text-right">{medida === "horas" ? "Horas" : "Eventos"}</th><th className="py-1 pr-3 text-right">%</th><th className="py-1 pr-3 text-right">% acum.</th><th /></tr></thead>
              <tbody className="divide-y divide-border">{rows.map((r) => (
                <tr key={r.key}><td className="py-1 pr-3">{r.key}</td><td className="tabular py-1 pr-3 text-right">{medida === "horas" ? formatHours(r.value) : r.value}</td>
                  <td className="tabular py-1 pr-3 text-right">{formatPercent(r.pct, 1)}</td><td className="tabular py-1 pr-3 text-right">{formatPercent(r.cumPct, 1)}</td>
                  <td className="py-1">{r.vital && <Badge tone="orange">Prioritaria</Badge>}</td></tr>
              ))}</tbody>
            </table>
            <p className="mt-2 text-xs text-muted">«Prioritaria»: causas que concentran ~80 % del total. Las horas bloqueadas se miden desde el bloqueo hasta su liberación (o hasta hoy si sigue abierta), no son horas-hombre.</p>
          </div>
        )}
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle>Restricciones abiertas ({open.length})</CardTitle>
          {open.length === 0 ? <p className="text-sm text-muted">No hay actividades bloqueadas.</p> : (
            <ul className="space-y-2 text-sm">{open.map((c) => (
              <li key={c.id} className="rounded-md border border-border p-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="red">{formatHours((now - Date.parse(c.started_at)) / H)}</Badge>
                  <span className="font-medium">{c.cause}</span>
                  {c.urgent && <Link href={`/urgentes/${c.urgent.id}`} className="ml-auto flex items-center gap-1 text-xs text-accent"><span className="font-mono">{c.urgent.code}</span><UrgentPriorityBadge p={c.urgent.priority} /><UrgentStatusBadge s={c.urgent.status} /></Link>}
                  {!c.urgent && <span className="ml-auto text-xs text-muted">Bloqueo manual</span>}
                </div>
                <p className="mt-1 text-xs text-muted">{[c.projects?.internal_code, c.panels?.tag, c.tasks?.title].filter(Boolean).join(" · ")} · desde {formatDateTime(c.started_at)}</p>
              </li>
            ))}</ul>
          )}
        </Card>
        <Card>
          <CardTitle>Horas de espera aprobadas por proyecto</CardTitle>
          {waitByProject.length === 0 ? <p className="text-sm text-muted">Sin horas de espera aprobadas en el periodo.</p> : (
            <ul className="space-y-2 text-sm">{waitByProject.map(([k, v]) => (
              <li key={k}>
                <div className="flex justify-between"><span>{k}</span><span className="tabular">{formatHours(v)}</span></div>
                <div className="mt-1 h-2 rounded bg-slate-100 dark:bg-slate-800"><div className="h-2 rounded" style={{ width: `${(v / waitByProject[0][1]) * 100}%`, background: "var(--series-1)" }} /></div>
              </li>
            ))}</ul>
          )}
          <p className="mt-3 text-xs text-muted">Horas registradas por los trabajadores como «espera» en reportes aprobados.</p>
        </Card>
      </div>

      <Card className="mt-4 overflow-x-auto">
        <CardTitle>Urgentes por categoría (periodo)</CardTitle>
        {cats.length === 0 ? <EmptyState title="Sin urgentes en el periodo" /> : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-muted"><tr><th className="py-1 pr-3">Categoría</th><th className="py-1 pr-3 text-right">Urgentes</th><th className="py-1 pr-3 text-right">Bloquean</th><th className="py-1 pr-3 text-right">1.ª resp. media</th><th className="py-1 pr-3 text-right">En plazo</th></tr></thead>
            <tbody className="divide-y divide-border">{cats.map(([k, e]) => (
              <tr key={k}><td className="py-1 pr-3">{k}</td><td className="tabular py-1 pr-3 text-right">{e.n}</td><td className="tabular py-1 pr-3 text-right">{e.blocking}</td>
                <td className="tabular py-1 pr-3 text-right">{e.answered ? `${Math.round(e.minutes / e.answered)} min` : "N/D"}</td>
                <td className="tabular py-1 pr-3 text-right">{e.answered ? formatPercent((e.onTime / e.answered) * 100, 0) : "N/D"}</td></tr>
            ))}</tbody>
          </table>
        )}
      </Card>
    </>
  );
}
