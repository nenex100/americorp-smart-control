"use client";
import { ActionForm } from "@/components/ui/action-form";
import { Field, inputClass } from "@/components/ui/primitives";
import { EXTERNAL_AREAS, URGENT_PRIORITY_LABELS, URGENT_STATUS_LABELS } from "@/config/labels";
import { addComment, updateUrgent } from "./actions";
import type { UrgentPriority, UrgentStatus } from "@/types/domain";

const MANAGER_STATUSES: UrgentStatus[] = ["recibido", "en_evaluacion", "asignado", "en_gestion", "pendiente_compra", "pendiente_entrega", "solucionado", "cerrado", "rechazado", "reabierto"];

export function ManageUrgentForm({ id, status, priority, users, assignedArea }:
  { id: string; status: UrgentStatus; priority: UrgentPriority; users: { id: string; full_name: string | null; email: string }[]; assignedArea: string | null }) {
  const next = status === "registrado" ? "recibido" : status;
  return (
    <ActionForm action={updateUrgent} submitLabel="Registrar gestión">
      {(fe) => (
        <>
          <input type="hidden" name="id" value={id} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nuevo estado" name="status">
              <select id="status" name="status" defaultValue={next} className={inputClass}>
                {MANAGER_STATUSES.map((s) => <option key={s} value={s}>{URGENT_STATUS_LABELS[s]}</option>)}
              </select>
            </Field>
            <Field label="Validar prioridad" name="priority">
              <select id="priority" name="priority" defaultValue={priority} className={inputClass}>
                {Object.entries(URGENT_PRIORITY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <Field label="Área responsable (sin cuenta en la app)" name="assigned_area">
              <input id="assigned_area" name="assigned_area" list="areas" defaultValue={assignedArea ?? ""} className={inputClass} />
              <datalist id="areas">{EXTERNAL_AREAS.map((a) => <option key={a} value={a} />)}</datalist>
            </Field>
            <Field label="Usuario responsable" name="assigned_user_id">
              <select id="assigned_user_id" name="assigned_user_id" defaultValue="" className={inputClass}>
                <option value="">— Sin cambio —</option>{users.map((u) => <option key={u.id} value={u.id}>{u.full_name ?? u.email}</option>)}
              </select>
            </Field>
            <Field label="Fecha/hora comprometida" name="committed_date"><input id="committed_date" name="committed_date" type="datetime-local" className={inputClass} /></Field>
            <Field label="Ref. solicitud de compra" name="purchase_request_ref"><input id="purchase_request_ref" name="purchase_request_ref" className={inputClass} /></Field>
            <Field label="Ref. orden de compra" name="purchase_order_ref" hint="Solo vínculo; el sistema no emite órdenes de compra"><input id="purchase_order_ref" name="purchase_order_ref" className={inputClass} /></Field>
          </div>
          <Field label="Solución (obligatoria para «Solucionado»)" name="solution" error={fe("solution")}>
            <textarea id="solution" name="solution" rows={2} className={`${inputClass} h-auto py-2`} />
          </Field>
          <Field label="Comentario para el solicitante" name="comment" hint="Obligatorio para rechazar o reabrir">
            <textarea id="comment" name="comment" rows={2} className={`${inputClass} h-auto py-2`} />
          </Field>
        </>
      )}
    </ActionForm>
  );
}

export function RequesterConfirmForm({ id }: { id: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <ActionForm action={updateUrgent} submitLabel="Confirmar solución" submitVariant="success">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="status" value="confirmado" />
        <Field label="Comentario (opcional)" name="comment"><input id="c1" name="comment" className={inputClass} /></Field>
      </ActionForm>
      <ActionForm action={updateUrgent} submitLabel="El problema continúa" submitVariant="danger">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="status" value="reabierto" />
        <Field label="¿Qué sigue fallando?" name="comment" required><input id="c2" name="comment" className={inputClass} required /></Field>
      </ActionForm>
    </div>
  );
}

export function CommentForm({ id }: { id: string }) {
  return (
    <ActionForm action={addComment} submitLabel="Comentar" resetOnSuccess className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <textarea name="body" rows={2} className={`${inputClass} h-auto py-2`} placeholder="Agregar información adicional…" required aria-label="Comentario" />
    </ActionForm>
  );
}
