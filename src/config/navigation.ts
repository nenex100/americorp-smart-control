import type { AppRole } from "@/types/domain";

export type IconName =
  | "LayoutDashboard" | "FolderKanban" | "CircuitBoard" | "CalendarRange" | "Factory" | "Users"
  | "Siren" | "Package" | "Wrench" | "ShieldCheck" | "FileText" | "Coins" | "BarChart3" | "History"
  | "Settings" | "Home" | "Timer" | "UserCircle" | "ClipboardCheck" | "Bell" | "OctagonAlert";

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  /** Módulo de una fase posterior: se muestra deshabilitado y con la fase indicada. */
  phase?: number;
}

const JEFE: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "LayoutDashboard" },
  { href: "/proyectos", label: "Proyectos", icon: "FolderKanban" },
  { href: "/tableros", label: "Tableros eléctricos", icon: "CircuitBoard" },
  { href: "/planificacion", label: "Planificación", icon: "CalendarRange", phase: 2 },
  { href: "/aprobaciones", label: "Producción y aprobaciones", icon: "ClipboardCheck" },
  { href: "/usuarios", label: "Personal y usuarios", icon: "Users" },
  { href: "/urgentes", label: "Urgentes", icon: "Siren" },
  { href: "/restricciones", label: "Restricciones", icon: "OctagonAlert" },
  { href: "/materiales", label: "Materiales", icon: "Package", phase: 3 },
  { href: "/herramientas", label: "Herramientas", icon: "Wrench", phase: 3 },
  { href: "/calidad", label: "Calidad y FAT", icon: "ShieldCheck", phase: 4 },
  { href: "/documentos", label: "Documentación", icon: "FileText", phase: 4 },
  { href: "/costos", label: "Costos", icon: "Coins", phase: 3 },
  { href: "/reportes", label: "Reportes", icon: "BarChart3", phase: 2 },
  { href: "/auditoria", label: "Auditoría", icon: "History" },
  { href: "/configuracion", label: "Configuración", icon: "Settings" },
];

const SUPERVISOR: NavItem[] = [
  { href: "/dashboard", label: "Dashboard operativo", icon: "LayoutDashboard" },
  { href: "/proyectos", label: "Proyectos asignados", icon: "FolderKanban" },
  { href: "/planificacion", label: "Planificación", icon: "CalendarRange", phase: 2 },
  { href: "/aprobaciones", label: "Actividades y revisión", icon: "ClipboardCheck" },
  { href: "/jornada", label: "Mi jornada", icon: "Timer" },
  { href: "/urgentes", label: "Urgentes", icon: "Siren" },
  { href: "/restricciones", label: "Restricciones", icon: "OctagonAlert" },
  { href: "/calidad", label: "Calidad", icon: "ShieldCheck", phase: 4 },
  { href: "/documentos", label: "Documentación", icon: "FileText", phase: 4 },
  { href: "/reportes", label: "Reportes", icon: "BarChart3", phase: 2 },
];

/** Gerencia: consulta de toda la información, sin acciones de gestión. */
const GERENCIA: NavItem[] = [
  { href: "/dashboard", label: "Dashboard gerencial", icon: "LayoutDashboard" },
  { href: "/proyectos", label: "Proyectos", icon: "FolderKanban" },
  { href: "/tableros", label: "Tableros eléctricos", icon: "CircuitBoard" },
  { href: "/aprobaciones", label: "Producción", icon: "ClipboardCheck" },
  { href: "/urgentes", label: "Urgentes", icon: "Siren" },
  { href: "/restricciones", label: "Restricciones", icon: "OctagonAlert" },
  { href: "/costos", label: "Costos", icon: "Coins", phase: 3 },
  { href: "/reportes", label: "Reportes", icon: "BarChart3", phase: 2 },
  { href: "/auditoria", label: "Auditoría", icon: "History" },
];

/** Navegación móvil inferior del técnico/practicante (5 botones). */
const OPERATIVO: NavItem[] = [
  { href: "/inicio", label: "Inicio", icon: "Home" },
  { href: "/jornada", label: "Mi jornada", icon: "Timer" },
  { href: "/urgentes", label: "Urgentes", icon: "Siren" },
  { href: "/documentos", label: "Documentos", icon: "FileText", phase: 4 },
  { href: "/perfil", label: "Mi perfil", icon: "UserCircle" },
];

export function navFor(role: AppRole): NavItem[] {
  if (role === "jefe") return JEFE;
  if (role === "gerencia") return GERENCIA;
  if (role === "supervisor") return SUPERVISOR;
  return OPERATIVO;
}

export function mobileNavFor(role: AppRole): NavItem[] {
  if (role === "tecnico" || role === "practicante") return OPERATIVO;
  const all = navFor(role).filter((i) => !i.phase);
  return [all[0], ...all.filter((i) => ["/urgentes", "/aprobaciones", "/proyectos"].includes(i.href)), { href: "/perfil", label: "Perfil", icon: "UserCircle" } as NavItem].slice(0, 5);
}
