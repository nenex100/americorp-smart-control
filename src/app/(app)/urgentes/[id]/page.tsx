import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { listActiveUsers } from "@/repositories/projects";
import { listEvidence } from "@/repositories/evidence";
import { Alert, Badge, Card, CardTitle, PageHeader } from "@/components/ui/primitives";
import { UrgentPriorityBadge, UrgentStatusBadge } from "@/components/ui/status-badges";
import { EvidenceGallery } from "@/components/evidence-gallery";
import { CommentForm, ManageUrgentForm, RequesterConfirmForm } from "@/features/urgents/manage-forms";
import { PhotoCapture } from "@/features/evidence/photo-capture";
import { formatDateTime, orNotIndicated } from "@/lib/format";
import { slaState } from "@/lib/time";
import { URGENT_STATUS_LABELS } from "@/config/labels";
import { SITE } from "@/config/site";
import type { UrgentPriority, UrgentStatus } from "@/types/domain";

export default async function UrgentDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ creado?: string }> }) {
  const profile = await requireProfile();
  const { id } = await params;
  const { creado } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("urgent_requests")
    .select("*, projects(name, internal_code), panels(tag), tasks(title), request_categories(name, is_safety), requester:requester_id(full_name), assignee:assigned_user_id(full_name)")
    .eq("id", id).maybeSingle();
  if (!data) notFound();
  const u = data as Record<string, unknown> & { id: string; code: string; description: string; priority: UrgentPriority; status: UrgentStatus; requester_id: string; project_id: string | null; panel_id: string | null; task_id: string | null; blocks_production: boolean; created_at: string; first_response_due: string; first_response_at: string | null; resolution_due: string | null; solved_at: string | null; assigned_area: string | null; solution: string | null; committed_date: string | null;
    projects: { name: string; internal_code: string } | null; panels: { tag: string } | null; tasks: { title: string } | null; request_categories: { name: string; is_safety: boolean }; requester: { full_name: string | null } | null; assignee: { full_name: string | null } | null };
  const [{ data: history }, { data: comments }, evidence] = await Promise.all([
    supabase.from("request_status_history").select("id, from_status, to_status, comment, created_at, actor:actor_id(full_name)").eq("request_id", id).order("created_at"),
    supabase.from("request_comments").select("id, body, created_at, author:author_id(full_name)").eq("request_id", id).order("created_at"),
    listEvidence({ urgent_request_id: id }),
  ]);
  const isManager = profile.role === "jefe" || profile.role === "supervisor";
  const isRequester = u.requester_id === profile.id;
  const users = isManager ? await listActiveUsers() : [];
  const frState = slaState(u.first_response_due, u.first_response_at);
  const resState = slaState(u.resolution_due, u.solved_at);
  const closed = ["cerrado", "rechazado", "confirmado"].includes(u.status);

  return (
    <>
      {creado && <div className="mb-4"><Alert tone="green">Urgente <b>{u.code}</b> registrado en el servidor y notificado al Jefe de Taller. Le avisaremos cuando haya respuesta.</Alert></div>}
      <PageHeader title={u.code} subtitle={`${u.request_categories.name} · ${u.projects ? `${u.projects.internal_code} ${u.projects.name}` : "Taller general"}`}
        actions={<><UrgentPriorityBadge p={u.priority} /><UrgentStatusBadge s={u.status} />{u.blocks_production && <Badge tone="red">Bloquea producción</Badge>}</>} />
      {u.request_categories.is_safety && !closed && <div className="mb-4"><Alert>Condición de seguridad: detenga el trabajo si existe peligro y comunique por los canales oficiales. La app no sustituye los procedimientos de emergencia.</Alert></div>}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardTitle>Requerimiento</CardTitle>
            <p className="whitespace-pre-line">{u.description}</p>
            <dl className="mt-4 grid gap-x-6 text-sm sm:grid-cols-2">
              {([
                ["Solicitante", u.requester?.full_name], ["Registrado", formatDateTime(u.created_at)], ["TAG", u.panels?.tag],
                ["Actividad", u.tasks?.title], ["Cantidad", u.quantity ? `${u.quantity} ${u.unit ?? ""}` : null], ["Marca / modelo", [u.brand, u.model].filter(Boolean).join(" / ") || null],
                ["N.º de parte", u.part_number], ["Fecha requerida", u.required_by], ["Impacto", u.impact], ["Solución sugerida", u.suggested_solution],
                ["Responsable", u.assigned_area ?? u.assignee?.full_name], ["Fecha comprometida", u.committed_date ? formatDateTime(u.committed_date) : null],
                ["Solicitud de compra", u.purchase_request_ref], ["Orden de compra", u.purchase_order_ref],
              ] as [string, unknown][]).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2 border-b border-border py-1.5"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{orNotIndicated(v as string)}</dd></div>
              ))}
            </dl>
            {u.solution && <div className="mt-4"><Alert tone="green"><b>Solución:</b> {u.solution}</Alert></div>}
          </Card>

          {isRequester && u.status === "solucionado" && (
            <Card><CardTitle>¿Se resolvió su requerimiento?</CardTitle><RequesterConfirmForm id={u.id} /></Card>
          )}
          {isManager && (!closed || u.status === "confirmado") && (
            <Card><CardTitle>Gestión</CardTitle><ManageUrgentForm id={u.id} status={u.status} priority={u.priority} users={users} assignedArea={u.assigned_area} /></Card>
          )}
          {isManager && closed && u.status !== "confirmado" && (
            <Card><CardTitle>Reabrir</CardTitle><ManageUrgentForm id={u.id} status={"reabierto"} priority={u.priority} users={users} assignedArea={u.assigned_area} /></Card>
          )}

          <Card>
            <CardTitle>Comentarios ({comments?.length ?? 0})</CardTitle>
            <ul className="mb-3 space-y-2 text-sm">
              {(comments ?? []).map((c) => {
                const author = (c as unknown as { author: { full_name: string | null } | null }).author;
                return <li key={c.id} className="rounded-lg bg-slate-50 p-2 dark:bg-slate-900"><p className="text-xs text-muted">{author?.full_name} · {formatDateTime(c.created_at)}</p><p>{c.body}</p></li>;
              })}
            </ul>
            {(isRequester || isManager) && <CommentForm id={u.id} />}
          </Card>

          <Card>
            <CardTitle>Fotografías</CardTitle>
            {(isRequester || isManager) && !closed && (
              <div className="mb-3"><PhotoCapture ctx={{ userId: profile.id, technician: profile.full_name ?? profile.email, projectId: u.project_id, projectName: u.projects?.name ?? "Taller general", panelId: u.panel_id, tag: u.panels?.tag ?? "", taskId: u.task_id, activity: `Urgente ${u.code}`, site: SITE.plant, urgentRequestId: u.id }} /></div>
            )}
            <EvidenceGallery items={evidence} />
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardTitle>Plazos (SLA)</CardTitle>
            <SlaRow label="Primera respuesta" due={u.first_response_due} done={u.first_response_at} state={frState} />
            <SlaRow label="Solución" due={u.resolution_due} done={u.solved_at} state={resState} />
            <p className="mt-2 text-xs text-muted">Plazos en tiempo calendario. Configuración por horario del taller: Fase 2.</p>
          </Card>
          <Card>
            <CardTitle>Historial</CardTitle>
            <ol className="space-y-3 border-l border-border pl-4 text-sm">
              {(history ?? []).map((h) => {
                const actor = (h as unknown as { actor: { full_name: string | null } | null }).actor;
                return (
                  <li key={h.id}>
                    <p className="font-medium">{URGENT_STATUS_LABELS[h.to_status as UrgentStatus]}</p>
                    <p className="text-xs text-muted">{actor?.full_name} · {formatDateTime(h.created_at)}</p>
                    {h.comment && <p className="text-xs">{h.comment}</p>}
                  </li>
                );
              })}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}

function SlaRow({ label, due, done, state }: { label: string; due: string | null; done: string | null; state: ReturnType<typeof slaState> }) {
  const tone = { cumplido: "green", vencido_cumplido: "orange", en_plazo: "blue", por_vencer: "orange", vencido: "red", sin_plazo: "slate" } as const;
  const text = { cumplido: "Cumplido", vencido_cumplido: "Atendido fuera de plazo", en_plazo: "En plazo", por_vencer: "Por vencer", vencido: "VENCIDO", sin_plazo: "Sin plazo" };
  return (
    <div className="flex items-center justify-between border-b border-border py-2 text-sm">
      <div><p className="font-medium">{label}</p><p className="text-xs text-muted">Objetivo: {formatDateTime(due)}{done ? ` · Atendido: ${formatDateTime(done)}` : ""}</p></div>
      <Badge tone={tone[state]}>{text[state]}</Badge>
    </div>
  );
}
