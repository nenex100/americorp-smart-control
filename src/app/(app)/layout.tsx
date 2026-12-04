import { isReadOnly, requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { mobileNavFor, navFor } from "@/config/navigation";
import { ROLE_LABELS } from "@/config/labels";
import { Sidebar } from "@/components/layout/sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { NotificationBell } from "@/components/layout/notification-bell";
import { ConnectionIndicator } from "@/components/layout/connection-indicator";
import { UrgentFab, UrgentHeaderButton } from "@/components/layout/urgent-button";
import { LogOut } from "lucide-react";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireProfile();
  const supabase = await createClient();
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true })
    .eq("user_id", profile.id).is("read_at", null);

  return (
    <div className="flex min-h-dvh">
      <Sidebar items={navFor(profile.role)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-card/90 px-4 backdrop-blur">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold md:hidden">AMERICORP SMART CONTROL</p>
            <p className="truncate text-xs text-muted">{profile.full_name ?? profile.email} · {ROLE_LABELS[profile.role]}</p>
          </div>
          <ConnectionIndicator />
          {!isReadOnly(profile.role) && <UrgentHeaderButton />}
          <NotificationBell userId={profile.id} initialUnread={count ?? 0} />
          <ThemeToggle />
          <form action="/auth/signout" method="post">
            <button className="grid size-9 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Cerrar sesión" title="Cerrar sesión">
              <LogOut className="size-4" />
            </button>
          </form>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 pb-36 md:p-6 md:pb-10">{children}</main>
      </div>
      {!isReadOnly(profile.role) && <UrgentFab />}
      <MobileNav items={mobileNavFor(profile.role)} />
    </div>
  );
}
