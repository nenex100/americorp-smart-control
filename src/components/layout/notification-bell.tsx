"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface Toast { id: string; title: string; body: string | null; link: string | null; priority: string }

/** Contador de no leídas + alertas en tiempo real (Supabase Realtime, filtrado por RLS). */
export function NotificationBell({ userId, initialUnread }: { userId: string; initialUnread: number }) {
  const [unread, setUnread] = useState(initialUnread);
  const [toast, setToast] = useState<Toast | null>(null);
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`notif-${userId}`)
      .on("postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        (payload: { new: unknown }) => {
          const n = payload.new as Toast;
          setUnread((u) => u + 1);
          setToast(n);
          if (n.priority === "critica" && "vibrate" in navigator) navigator.vibrate?.([200, 100, 200]);
          router.refresh();
        })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [userId, router]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <>
      <Link href="/notificaciones" className="relative grid size-9 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
        aria-label={`Notificaciones: ${unread} sin leer`}>
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </Link>
      {toast && (
        <div role="alert" className={`fixed right-4 top-20 z-50 w-80 rounded-xl border p-3 shadow-lg ${toast.priority === "critica" ? "border-red-300 bg-red-50 text-red-900" : "border-border bg-card"}`}>
          <p className="text-sm font-semibold">{toast.title}</p>
          {toast.body && <p className="mt-1 line-clamp-3 text-sm">{toast.body}</p>}
          <div className="mt-2 flex gap-3 text-sm">
            {toast.link && <Link className="font-medium text-accent" href={toast.link} onClick={() => setToast(null)}>Ver</Link>}
            <button className="text-muted" onClick={() => setToast(null)}>Cerrar</button>
          </div>
        </div>
      )}
    </>
  );
}
