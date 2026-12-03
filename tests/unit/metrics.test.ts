import { describe, expect, it } from "vitest";
import { deviationPoints, safeRatio, weightedProgress } from "@/lib/metrics";

describe("avance físico ponderado", () => {
  it("usa ponderaciones, no promedio simple", () => {
    // promedio simple sería 50; ponderado = 0.8*100 + 0.2*0 = 80
    expect(weightedProgress([{ weight: 80, progress: 100 }, { weight: 20, progress: 0 }]).value).toBe(80);
  });
  it("normaliza si las ponderaciones no suman 100 e informa la suma", () => {
    const r = weightedProgress([{ weight: 30, progress: 100 }, { weight: 30, progress: 50 }]);
    expect(r.value).toBe(75);
    expect(r.weightSum).toBe(60);
  });
  it("N/D sin ponderaciones", () => {
    expect(weightedProgress([{ weight: null, progress: 100 }]).value).toBeNull();
    expect(weightedProgress([]).value).toBeNull();
  });
});

describe("razones seguras", () => {
  it("controla división por cero", () => expect(safeRatio(5, 0)).toBeNull());
  it("N/D con datos faltantes", () => expect(safeRatio(null, 10)).toBeNull());
  it("utilización productiva", () => expect(safeRatio(36, 45)).toBe(80));
});

describe("desviación en puntos porcentuales", () => {
  it("real - planificado", () => expect(deviationPoints(42.5, 50)).toBe(-7.5));
  it("N/D", () => expect(deviationPoints(null, 50)).toBeNull());
});
