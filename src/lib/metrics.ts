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
