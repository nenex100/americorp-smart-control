import { describe, expect, it } from "vitest";
import { formatDate, formatTime, limaDateISO, limaLocalToISO, orNotIndicated, formatPercent } from "@/lib/format";

describe("configuración regional Perú (America/Lima, UTC-5)", () => {
  it("DD/MM/AAAA", () => expect(formatDate("2026-12-03T15:00:00Z")).toBe("03/12/2026"));
  it("fecha sin hora no cambia de día", () => expect(formatDate("2026-01-01")).toBe("01/01/2026"));
  it("23:30 de Lima es otro día en UTC", () => {
    expect(limaDateISO(new Date("2026-12-04T04:30:00Z"))).toBe("2026-12-03");
  });
  it("hora local de Lima → UTC", () => expect(limaLocalToISO("2026-12-03", "08:30")).toBe("2026-12-03T13:30:00.000Z"));
  it("hora 24 h", () => expect(formatTime("2026-12-03T18:05:00Z")).toBe("13:05"));
  it("NO INDICADO para datos técnicos ausentes", () => {
    expect(orNotIndicated(null)).toBe("NO INDICADO");
    expect(orNotIndicated("")).toBe("NO INDICADO");
    expect(orNotIndicated("440 V")).toBe("440 V");
  });
  it("N/D en porcentajes sin datos", () => expect(formatPercent(null)).toBe("N/D"));
});
