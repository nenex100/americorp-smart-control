import Link from "next/link";
import { Siren, Timer } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle, PageHeader } from "@/components/ui/primitives";
import { ApprovalBadge, UrgentStatusBadge } from "@/components/ui/status-badges";
import { formatDate, formatDateTime, limaDateISO } from "@/lib/format";
import type { ApprovalStatus, UrgentStatus } from "@/types/domain";

export default async function HomePage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const today = limaDateISO();
  const [tasks, urgents, reports, notifs] = await Promise.all([
    supabase.from("tasks").select("id, status, task_assignments!inner(user_id)").eq("task_assignments.user_id", profile.id).in("status", ["pendiente", "en_progreso", "pausada", "bloqueada"]),
    supabase.from("urgent_requests").select("id, code, description, status").eq("requester_id", profile.id).not("status", "in", "(cerrado,rechazado,confirmado)").order("created_at", { ascending: false }),
    supabase.from("daily_reports").select("id, report_date, status, last_comment").eq("user_id", profile.id).order("report_date", { ascending: false }).limit(5),
    supabase.from("notifications").select("id, title, created_at, link").eq("user_id", profile.id).is("read_at", null).order("created_at", { ascending: false }).limit(5),
  ]);
  const t = tasks.data ?? [];
  return (
    <>
      <PageHeader title={`Hola, ${profile.full_name?.split(" ")[0] ?? ""}`} subtitle={formatDate(today)} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/jornada"><Card className="flex items-center gap-4 hover:shadow-md"><Timer className="size-10 text-accent" /><div><p className="text-lg font-semibold">Mi jornada</p><p className="text-sm text-muted">{t.length} actividad(es) pendiente(s){t.some((x) => x.status === "bloqueada") ? " · hay bloqueadas" : ""}</p></div></Card></Link>
        <Link href="/urgentes/nuevo"><Card className="flex items-center gap-4 border-red-300 bg-red-50 hover:shadow-md dark:bg-red-950/40"><Siren className="size-10 text-red-600" /><div><p className="text-lg font-semibold text-red-700 dark:text-red-300">REPORTAR URGENTE</p><p className="text-sm text-muted">Faltantes, bloqueos, seguridad</p></div></Card></Link>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardTitle>Mis urgentes abiertos</CardTitle>
          <ul className="space-y-2 text-sm">{(urgents.data ?? []).map((u) => (
            <li key={u.id}><Link href={`/urgentes/${u.id}`} className="flex items-center gap-2"><span className="font-mono text-xs">{u.code}</span><span className="flex-1 truncate">{u.description}</span><UrgentStatusBadge s={u.status as UrgentStatus} /></Link></li>
          ))}{!urgents.data?.length && <li className="text-muted">Ninguno.</li>}</ul>
        </Card>
        <Card>
          <CardTitle>Mis reportes</CardTitle>
          <ul className="space-y-2 text-sm">{(reports.data ?? []).map((r) => (
            <li key={r.id}><Link href={`/jornada?fecha=${r.report_date}`} className="flex items-center justify-between"><span>{formatDate(r.report_date)}</span><ApprovalBadge s={r.status as ApprovalStatus} /></Link>{r.status === "observado" && <p className="text-xs text-orange-600">{r.last_comment}</p>}</li>
          ))}{!reports.data?.length && <li className="text-muted">Aún no hay reportes.</li>}</ul>
        </Card>
        <Card>
          <CardTitle action={<Link href="/notificaciones" className="text-xs text-accent">Ver todas</Link>}>Notificaciones nuevas</CardTitle>
          <ul className="space-y-2 text-sm">{(notifs.data ?? []).map((n) => (
            <li key={n.id}><Link href={n.link ?? "/notificaciones"}>{n.title}<span className="block text-xs text-muted">{formatDateTime(n.created_at)}</span></Link></li>
          ))}{!notifs.data?.length && <li className="text-muted">Sin novedades.</li>}</ul>
        </Card>
      </div>
    </>
  );
}
