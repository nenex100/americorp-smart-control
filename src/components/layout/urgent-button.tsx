import Link from "next/link";
import { Siren } from "lucide-react";

/** Botón rojo REPORTAR URGENTE (flotante en móvil, en cabecera en escritorio). */
export function UrgentFab() {
  return (
    <Link href="/urgentes/nuevo"
      className="fixed bottom-20 right-4 z-30 flex items-center gap-2 rounded-full bg-red-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-red-600/30 active:scale-95 md:hidden">
      <Siren className="size-5" /> REPORTAR URGENTE
    </Link>
  );
}

export function UrgentHeaderButton() {
  return (
    <Link href="/urgentes/nuevo"
      className="hidden items-center gap-2 rounded-lg bg-red-600 px-3 py-2 text-sm font-bold text-white hover:bg-red-700 md:flex">
      <Siren className="size-4" /> REPORTAR URGENTE
    </Link>
  );
}
