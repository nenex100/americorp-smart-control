/** Cálculos puros de tiempo (probados en tests/unit/time.test.ts). */

export interface Interval {
  started_at: string;
  ended_at: string | null;
}

/** Milisegundos transcurridos; un tramo abierto se calcula contra `now` (cronómetro persistente). */
export function intervalMs(i: Interval, now: number = Date.now()): number {
  const start = Date.parse(i.started_at);
  const end = i.ended_at ? Date.parse(i.ended_at) : now;
  return Math.max(0, end - start);
}

export function totalHours(items: Interval[], now: number = Date.now()): number {
  return items.reduce((acc, i) => acc + intervalMs(i, now), 0) / 3_600_000;
}

export function formatDuration(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return [h, m, sec].map((n) => String(n).padStart(2, "0")).join(":");
}

/** ¿Se superponen dos intervalos semiabiertos [a,b)? Tramos abiertos = infinito. */
export function overlaps(a: Interval, b: Interval): boolean {
  const aStart = Date.parse(a.started_at);
  const aEnd = a.ended_at ? Date.parse(a.ended_at) : Infinity;
  const bStart = Date.parse(b.started_at);
  const bEnd = b.ended_at ? Date.parse(b.ended_at) : Infinity;
  return aStart < bEnd && bStart < aEnd;
}

/** Estado del plazo (SLA) de un urgente. */
export function slaState(dueISO: string | null, doneISO: string | null, now: number = Date.now()):
  "cumplido" | "vencido_cumplido" | "en_plazo" | "por_vencer" | "vencido" | "sin_plazo" {
  if (!dueISO) return "sin_plazo";
  const due = Date.parse(dueISO);
  if (doneISO) return Date.parse(doneISO) <= due ? "cumplido" : "vencido_cumplido";
  if (now > due) return "vencido";
  return due - now < 15 * 60_000 ? "por_vencer" : "en_plazo";
}

/** Marca temporal de la solicitud (Server Components). */
export function requestTime(): number {
  return Date.now();
}
