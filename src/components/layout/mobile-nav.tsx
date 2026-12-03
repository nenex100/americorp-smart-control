"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { ICONS } from "./icons";
import type { NavItem } from "@/config/navigation";

export function MobileNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Navegación inferior"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
      {items.map((item) => {
        const Icon = ICONS[item.icon];
        const active = pathname === item.href || pathname.startsWith(item.href + "/");
        const inner = (
          <>
            <Icon className="size-5" />
            <span className="text-[10px] leading-tight">{item.label}</span>
          </>
        );
        return item.phase ? (
          <span key={item.href} className="flex flex-col items-center gap-0.5 py-2 text-slate-400" title={`Disponible en Fase ${item.phase}`}>
            {inner}
          </span>
        ) : (
          <Link key={item.href} href={item.href}
            className={cn("flex flex-col items-center gap-0.5 py-2", active ? "text-accent" : "text-muted")}>
            {inner}
          </Link>
        );
      })}
    </nav>
  );
}
