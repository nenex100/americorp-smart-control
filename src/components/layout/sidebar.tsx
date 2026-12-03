"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronsLeft, ChevronsRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { ICONS } from "./icons";
import type { NavItem } from "@/config/navigation";
import { SITE } from "@/config/site";

export function Sidebar({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preferencia local leída tras montar
    setCollapsed(localStorage.getItem("sidebar-collapsed") === "1");
  }, []);
  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem("sidebar-collapsed", c ? "0" : "1");
      return !c;
    });
  };
  return (
    <aside className={cn("sticky top-0 hidden h-dvh shrink-0 flex-col bg-brand text-slate-200 transition-[width] md:flex", collapsed ? "w-16" : "w-64")}>
      <div className="flex h-16 items-center gap-2 border-b border-white/10 px-3">
        {collapsed ? (
          <Image src="/icons/icon-192.png" alt="AMERICORP" width={36} height={36} className="mx-auto rounded-md" />
        ) : (
          <div className="leading-tight">
            <Image src="/brand/americorp-logo.png" alt="AMERICORP — Ingeniería y Medio Ambiente" width={168} height={44} priority unoptimized className="h-auto w-[168px]" />
            <p className="mt-0.5 text-[10px] uppercase tracking-widest text-slate-300">Smart Control</p>
          </div>
        )}
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto p-2" aria-label="Navegación principal">
        {items.map((item) => {
          const Icon = ICONS[item.icon];
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          if (item.phase) {
            return (
              <span key={item.href} title={`Disponible en Fase ${item.phase}`}
                className="flex cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-500">
                <Icon className="size-4 shrink-0" />
                {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                {!collapsed && <span className="rounded bg-white/5 px-1.5 text-[10px]">F{item.phase}</span>}
              </span>
            );
          }
          return (
            <Link key={item.href} href={item.href} title={collapsed ? item.label : undefined}
              className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                active ? "bg-white/10 font-medium text-white" : "hover:bg-white/5 hover:text-white")}>
              <Icon className="size-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-white/10 p-2">
        <button onClick={toggle} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs text-slate-400 hover:bg-white/5"
          aria-label={collapsed ? "Expandir menú" : "Plegar menú"}>
          {collapsed ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" /> {SITE.plant}</>}
        </button>
      </div>
    </aside>
  );
}
