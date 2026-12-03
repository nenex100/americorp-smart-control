/** Indicadores (docs/BUSINESS_RULES.md). Devuelven null (N/D) cuando faltan datos válidos. */

export function safeRatio(num: number | null | undefined, den: number | null | undefined): number | null {
  if (num === null || num === undefined || den === null || den === undefined) return null;
  if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null;
  return (num / den) * 100;
}

export interface WeightedItem {
  weight: number | null;
  progress: number;
}

/** Avance físico ponderado. Si no hay ponderaciones válidas que sumen > 0 devuelve null.
 *  Las ponderaciones se normalizan; `weightSum` permite advertir cuando no suman 100. */
export function weightedProgress(items: WeightedItem[]): { value: number | null; weightSum: number } {
  const weighted = items.filter((i) => i.weight !== null && i.weight > 0);
  const weightSum = weighted.reduce((a, i) => a + (i.weight ?? 0), 0);
  if (weightSum <= 0) return { value: null, weightSum: 0 };
  const value = weighted.reduce((a, i) => a + (i.weight ?? 0) * i.progress, 0) / weightSum;
  return { value: Math.round(value * 100) / 100, weightSum };
}

export function deviationPoints(actual: number | null, planned: number | null): number | null {
  if (actual === null || planned === null) return null;
  return Math.round((actual - planned) * 100) / 100;
}

export interface ParetoRow {
  key: string;
  value: number;
  /** % del total */
  pct: number;
  /** % acumulado */
  cumPct: number;
  /** Pertenece al grupo "pocos vitales" (las causas que acumulan hasta el 80 %, incluida la que cruza el umbral). */
  vital: boolean;
}

/** Agrupa por clave, ordena de mayor a menor y calcula el acumulado (análisis de Pareto 80/20). */
export function pareto(items: { key: string; value: number }[], threshold = 80): ParetoRow[] {
  const sums = new Map<string, number>();
  for (const i of items) if (Number.isFinite(i.value) && i.value > 0) sums.set(i.key, (sums.get(i.key) ?? 0) + i.value);
  const total = [...sums.values()].reduce((a, v) => a + v, 0);
  if (total <= 0) return [];
  let cum = 0;
  return [...sums.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"))
    .map(([key, value]) => {
      const before = cum;
      cum += value;
      const r2 = (n: number) => Math.round(n * 100) / 100;
      return { key, value: r2(value), pct: r2((value / total) * 100), cumPct: r2((cum / total) * 100), vital: (before / total) * 100 < threshold };
    });
}
