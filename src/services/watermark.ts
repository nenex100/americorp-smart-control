/** Marca de agua con Canvas (cliente). La marca de agua NO es evidencia infalsificable:
 *  la trazabilidad se apoya en metadatos guardados en servidor (received_at, usuario, original). */

export interface WatermarkInfo {
  technician: string;
  project: string;
  tag: string;
  activity: string;
  site: string;
  takenAt: Date;
  coords?: { lat: number; lng: number } | null;
}

export function watermarkLines(i: WatermarkInfo): string[] {
  const fmt = new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  });
  const lines = [
    "AMERICORP SMART CONTROL",
    `${i.technician} · ${fmt.format(i.takenAt)}`,
    `Proyecto: ${i.project} · TAG: ${i.tag || "—"}`,
    `Actividad: ${i.activity || "—"}`,
    `Sede: ${i.site}`,
  ];
  if (i.coords) lines.push(`GPS: ${i.coords.lat.toFixed(6)}, ${i.coords.lng.toFixed(6)}`);
  return lines;
}

export function fitSize(w: number, h: number, maxPx: number) {
  const scale = Math.min(1, maxPx / Math.max(w, h));
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

export async function applyWatermark(file: Blob, info: WatermarkInfo, opts = { maxPx: 1920, quality: 0.82 }) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { width, height } = fitSize(bitmap.width, bitmap.height, opts.maxPx);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas no disponible");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const lines = watermarkLines(info);
  const fontSize = Math.max(14, Math.round(width / 55));
  const pad = Math.round(fontSize * 0.6);
  const lineH = Math.round(fontSize * 1.3);
  const boxH = lines.length * lineH + pad * 2;
  ctx.fillStyle = "rgba(20, 46, 73, 0.72)";
  ctx.fillRect(0, height - boxH, width, boxH);
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "top";
  lines.forEach((l, idx) => {
    ctx.font = `${idx === 0 ? "bold " : ""}${fontSize}px system-ui, sans-serif`;
    ctx.fillText(l, pad, height - boxH + pad + idx * lineH, width - pad * 2);
  });

  const blob: Blob = await new Promise((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error("No se pudo procesar la imagen"))), "image/jpeg", opts.quality));
  return { blob, width, height };
}
