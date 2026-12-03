"use client";
import { useRef, useState } from "react";
import { Camera, ImagePlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { applyWatermark } from "@/services/watermark";
import { Alert, Button } from "@/components/ui/primitives";
import { useRouter } from "next/navigation";

export interface PhotoContext {
  userId: string;
  technician: string;
  projectId: string | null;
  projectName: string;
  panelId: string | null;
  tag: string;
  taskId: string | null;
  activity: string;
  site: string;
  urgentRequestId?: string | null;
}

type Status = { kind: "idle" } | { kind: "working"; msg: string } | { kind: "ok"; msg: string } | { kind: "error"; msg: string };
const MAX_BYTES = 25 * 1024 * 1024;

async function getCoords(): Promise<{ lat: number; lng: number } | null> {
  // Solo si el usuario autorizó la ubicación; nunca se inventan coordenadas ni se rastrea en segundo plano.
  if (!("geolocation" in navigator)) return null;
  try {
    const perm = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
    if (perm && perm.state !== "granted") return null;
  } catch { return null; }
  return new Promise((resolve) => navigator.geolocation.getCurrentPosition(
    (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), () => resolve(null), { timeout: 4000, maximumAge: 60000 }));
}

export function PhotoCapture({ ctx, compact }: { ctx: PhotoContext; compact?: boolean }) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const router = useRouter();

  async function handle(file: File | undefined, mode: "camara" | "importada") {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setStatus({ kind: "error", msg: "El archivo no es una imagen" });
    if (file.size > MAX_BYTES) return setStatus({ kind: "error", msg: "La imagen supera 25 MB" });
    if (!navigator.onLine) return setStatus({ kind: "error", msg: "Sin conexión: la foto NO se envió. Intente cuando tenga señal (modo offline: Fase 5)." });
    try {
      setStatus({ kind: "working", msg: "Procesando…" });
      const takenAt = mode === "camara" ? new Date() : new Date(file.lastModified);
      const coords = mode === "camara" ? await getCoords() : null;
      const { blob, width, height } = await applyWatermark(file, { ...ctx, project: ctx.projectName, takenAt, coords });
      const id = crypto.randomUUID();
      const now = new Date();
      const base = `${ctx.userId}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${id}`;
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const supabase = createClient();
      setStatus({ kind: "working", msg: "Subiendo…" });
      const up1 = await supabase.storage.from("evidence").upload(`${base}-original.${ext}`, file, { contentType: file.type, upsert: false });
      if (up1.error && !/exists/i.test(up1.error.message)) throw up1.error;
      const up2 = await supabase.storage.from("evidence").upload(`${base}-processed.jpg`, blob, { contentType: "image/jpeg", upsert: false });
      if (up2.error && !/exists/i.test(up2.error.message)) throw up2.error;
      const { error } = await supabase.from("evidence_files").insert({
        client_id: id, project_id: ctx.projectId, panel_id: ctx.panelId, task_id: ctx.taskId, urgent_request_id: ctx.urgentRequestId ?? null,
        capture_mode: mode, original_path: `${base}-original.${ext}`, processed_path: `${base}-processed.jpg`,
        mime_type: file.type, size_bytes: file.size, width, height, device_taken_at: takenAt.toISOString(),
        latitude: coords?.lat ?? null, longitude: coords?.lng ?? null,
        metadata: { original_name: file.name, user_agent: navigator.userAgent.slice(0, 200) },
      });
      if (error && error.code !== "23505") throw error;
      setStatus({ kind: "ok", msg: "Foto guardada en servidor" });
      router.refresh();
    } catch (e) {
      console.error(e);
      setStatus({ kind: "error", msg: "No se pudo guardar la foto. Reintente." });
    } finally {
      if (cameraRef.current) cameraRef.current.value = "";
      if (importRef.current) importRef.current.value = "";
    }
  }

  const busy = status.kind === "working";
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" size={compact ? "sm" : "md"} disabled={busy} onClick={() => cameraRef.current?.click()}>
          <Camera className="size-4" /> {busy ? status.msg : "Tomar foto"}
        </Button>
        <Button type="button" variant="ghost" size={compact ? "sm" : "md"} disabled={busy} onClick={() => importRef.current?.click()}>
          <ImagePlus className="size-4" /> Adjuntar
        </Button>
      </div>
      {/* capture="environment" prioriza la cámara posterior donde el navegador lo soporta */}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => handle(e.target.files?.[0], "camara")} />
      <input ref={importRef} type="file" accept="image/*" hidden onChange={(e) => handle(e.target.files?.[0], "importada")} />
      {status.kind === "ok" && <Alert tone="green">{status.msg}</Alert>}
      {status.kind === "error" && <Alert>{status.msg}</Alert>}
    </div>
  );
}
