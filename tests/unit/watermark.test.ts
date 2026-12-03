import { describe, expect, it } from "vitest";
import { fitSize, watermarkLines } from "@/services/watermark";

describe("marca de agua", () => {
  const info = { technician: "Técnico Demo", project: "[DEMO] NEXA", tag: "TG-01", activity: "Cableado", site: "Planta Villa El Salvador", takenAt: new Date("2026-12-03T15:04:05Z") };
  it("incluye los campos requeridos en hora de Lima", () => {
    const l = watermarkLines(info).join("\n");
    expect(l).toContain("AMERICORP SMART CONTROL");
    expect(l).toContain("Técnico Demo");
    expect(l).toContain("03/12/2026");
    expect(l).toContain("10:04:05");
    expect(l).toContain("TG-01");
    expect(l).toContain("Planta Villa El Salvador");
  });
  it("no inventa coordenadas", () => expect(watermarkLines(info).some((x) => x.startsWith("GPS"))).toBe(false));
  it("incluye GPS solo cuando existe", () => expect(watermarkLines({ ...info, coords: { lat: -12.2, lng: -76.94 } }).at(-1)).toContain("GPS"));
  it("reduce sin agrandar", () => {
    expect(fitSize(4000, 3000, 1920)).toEqual({ width: 1920, height: 1440 });
    expect(fitSize(800, 600, 1920)).toEqual({ width: 800, height: 600 });
  });
});
