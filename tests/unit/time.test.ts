import { describe, expect, it } from "vitest";
import { formatDuration, intervalMs, overlaps, slaState, totalHours } from "@/lib/time";

const T = (h: number, m = 0) => `2026-12-03T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00Z`;

describe("cronómetro persistente", () => {
  it("calcula un tramo abierto contra la hora actual aunque la app se haya cerrado", () => {
    const now = Date.parse(T(15, 30));
    expect(intervalMs({ started_at: T(13), ended_at: null }, now)).toBe(2.5 * 3600_000);
  });
  it("suma tramos cerrados y abiertos", () => {
    const now = Date.parse(T(12));
    expect(totalHours([{ started_at: T(8, 30), ended_at: T(10) }, { started_at: T(11), ended_at: null }], now)).toBeCloseTo(2.5);
  });
  it("nunca devuelve tiempo negativo", () => {
    expect(intervalMs({ started_at: T(10), ended_at: T(9) })).toBe(0);
  });
  it("formatea HH:MM:SS", () => {
    expect(formatDuration(3_723_000)).toBe("01:02:03");
  });
});

describe("superposición de horas", () => {
  it("detecta solapamiento", () => {
    expect(overlaps({ started_at: T(8), ended_at: T(10) }, { started_at: T(9), ended_at: T(11) })).toBe(true);
  });
  it("tramos contiguos no se superponen (intervalo semiabierto)", () => {
    expect(overlaps({ started_at: T(8), ended_at: T(10) }, { started_at: T(10), ended_at: T(11) })).toBe(false);
  });
  it("un tramo abierto se superpone con cualquier registro posterior", () => {
    expect(overlaps({ started_at: T(8), ended_at: null }, { started_at: T(17), ended_at: T(18) })).toBe(true);
  });
});

describe("SLA de urgentes", () => {
  const now = Date.parse(T(12));
  it("vencido sin respuesta", () => expect(slaState(T(11), null, now)).toBe("vencido"));
  it("por vencer (< 15 min)", () => expect(slaState(T(12, 10), null, now)).toBe("por_vencer"));
  it("en plazo", () => expect(slaState(T(13), null, now)).toBe("en_plazo"));
  it("cumplido", () => expect(slaState(T(13), T(12, 30), now)).toBe("cumplido"));
  it("atendido fuera de plazo", () => expect(slaState(T(11), T(11, 30), now)).toBe("vencido_cumplido"));
  it("sin plazo", () => expect(slaState(null, null, now)).toBe("sin_plazo"));
});
