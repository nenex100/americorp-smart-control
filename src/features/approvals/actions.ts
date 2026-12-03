"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { dbFail, zodFail } from "@/lib/action-utils";
import type { ActionResult } from "@/types/domain";

const schema = z.object({
  report_ids: z.array(z.uuid()).min(1, "Seleccione al menos un reporte"),
  decision: z.enum(["validar", "observar", "aprobar", "rechazar"]),
  comment: z.string().trim().max(2000).optional(),
});

export async function decideReports(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const profile = await requireProfile(["jefe", "supervisor"]);
  const parsed = schema.safeParse({ report_ids: fd.getAll("report_ids"), decision: fd.get("decision"), comment: fd.get("comment") ?? undefined });
  if (!parsed.success) return zodFail(parsed.error);
  const { report_ids, decision, comment } = parsed.data;
  const supabase = await createClient();
  // Supervisor: revisión intermedia. Jefe: decisión definitiva (o validación si se configura revisión previa).
  const useReview = profile.role === "supervisor" || decision === "validar";
  if (profile.role === "supervisor" && !["validar", "observar"].includes(decision)) {
    return { ok: false, error: "El supervisor solo puede validar u observar" };
  }
  if (useReview) {
    for (const id of report_ids) {
      const { error } = await supabase.rpc("review_daily_report", { p_report: id, p_decision: decision, p_comment: comment || null });
      if (error) return dbFail(error);
    }
  } else {
    const d = decision === "observar" ? "observar" : decision;
    const { error } = await supabase.rpc("decide_daily_reports", { p_reports: report_ids, p_decision: d, p_comment: comment || null });
    if (error) return dbFail(error);
  }
  revalidatePath("/aprobaciones");
  revalidatePath("/dashboard");
  return { ok: true, message: `${report_ids.length} reporte(s) procesado(s)` };
}
