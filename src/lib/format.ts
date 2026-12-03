import { SITE } from "@/config/site";

const tz = SITE.timezone;

/** DD/MM/AAAA en hora de Lima. */
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T12:00:00-05:00`) // fechas sin hora: mediodía Lima evita saltos de día
    : new Date(value);
  return new Intl.DateTimeFormat("es-PE", { timeZone: tz, day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
}

export function formatTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("es-PE", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(value));
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  return `${formatDate(value)} ${formatTime(value)}`;
}

/** Fecha operativa (YYYY-MM-DD) en Lima. */
export function limaDateISO(value: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(value);
  const get = (t: string) => parts.find((p) => p.type === t)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Convierte fecha (YYYY-MM-DD) + hora (HH:mm) de Lima a ISO UTC. Lima no usa horario de verano (UTC-5). */
export function limaLocalToISO(date: string, time: string): string {
  return new Date(`${date}T${time}:00-05:00`).toISOString();
}

export function formatHours(h: number | null | undefined): string {
  if (h === null || h === undefined || Number.isNaN(h)) return "N/D";
  return `${h.toLocaleString("es-PE", { minimumFractionDigits: 1, maximumFractionDigits: 2 })} h`;
}

export function formatPercent(p: number | null | undefined, digits = 1): string {
  if (p === null || p === undefined || Number.isNaN(p)) return "N/D";
  return `${p.toLocaleString("es-PE", { maximumFractionDigits: digits })} %`;
}

export function orNotIndicated(v: string | number | null | undefined): string {
  return v === null || v === undefined || v === "" ? "NO INDICADO" : String(v);
}
