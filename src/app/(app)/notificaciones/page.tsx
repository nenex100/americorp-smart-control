import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { markAllRead, markRead } from "@/features/notifications/actions";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";

export default async function NotificationsPage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("*").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(100);
  const rows = data ?? [];
  return (
    <>
      <PageHeader title="Notificaciones" subtitle="Centro de notificaciones internas"
        actions={<form action={markAllRead}><Button variant="secondary">Marcar todas como leídas</Button></form>} />
      {rows.length === 0 ? <EmptyState title="Sin notificaciones" /> : (
        <Card className="p-0"><ul className="divide-y divide-border">
          {rows.map((n) => (
            <li key={n.id} className={cn("flex items-start gap-3 p-3", !n.read_at && "bg-blue-50/60 dark:bg-blue-950/30")}>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{n.title} {n.priority === "critica" && <Badge tone="red">Crítica</Badge>}{n.priority === "alta" && <Badge tone="orange">Alta</Badge>}</p>
                {n.body && <p className="text-sm text-muted">{n.body}</p>}
                <p className="text-xs text-muted">{formatDateTime(n.created_at)}</p>
              </div>
              {n.link && <Link href={n.link} className="text-sm font-medium text-accent">Abrir</Link>}
              {!n.read_at && <form action={markRead.bind(null, n.id)}><button className="text-xs text-muted hover:text-foreground">Leída</button></form>}
            </li>
          ))}
        </ul></Card>
      )}
      <p className="mt-3 text-xs text-muted">Notificaciones push al celular y correo electrónico: Fase 2.</p>
    </>
  );
}
