import { Badge, type Tone } from "./primitives";
import {
  APPROVAL_STATUS_LABELS, PRIORITY_LABELS, PROJECT_STATUS_LABELS, TASK_STATUS_LABELS,
  URGENT_PRIORITY_LABELS, URGENT_STATUS_LABELS,
} from "@/config/labels";
import type { ApprovalStatus, PriorityLevel, ProjectStatus, TaskStatus, UrgentPriority, UrgentStatus } from "@/types/domain";

export function PriorityBadge({ p }: { p: PriorityLevel }) {
  const t: Record<PriorityLevel, Tone> = { baja: "slate", media: "blue", alta: "orange", critica: "red" };
  return <Badge tone={t[p]}>{PRIORITY_LABELS[p]}</Badge>;
}
export function UrgentPriorityBadge({ p }: { p: UrgentPriority }) {
  const t: Record<UrgentPriority, Tone> = { P1: "red", P2: "orange", P3: "yellow", P4: "slate" };
  return <Badge tone={t[p]}>{URGENT_PRIORITY_LABELS[p]}</Badge>;
}
export function UrgentStatusBadge({ s }: { s: UrgentStatus }) {
  const t: Tone = ["solucionado", "confirmado", "cerrado"].includes(s) ? "green"
    : s === "rechazado" ? "slate" : s === "reabierto" ? "red" : s === "registrado" ? "orange" : "blue";
  return <Badge tone={t}>{URGENT_STATUS_LABELS[s]}</Badge>;
}
export function TaskStatusBadge({ s }: { s: TaskStatus }) {
  const t: Record<TaskStatus, Tone> = { pendiente: "slate", en_progreso: "blue", pausada: "yellow", bloqueada: "red", completada: "green", cancelada: "slate" };
  return <Badge tone={t[s]}>{TASK_STATUS_LABELS[s]}</Badge>;
}
export function ApprovalBadge({ s }: { s: ApprovalStatus }) {
  const t: Record<ApprovalStatus, Tone> = { borrador: "slate", enviado: "blue", en_revision: "blue", observado: "orange", aprobado: "green", rechazado: "red", corregido: "yellow" };
  return <Badge tone={t[s]}>{APPROVAL_STATUS_LABELS[s]}</Badge>;
}
export function ProjectStatusBadge({ s, blocked }: { s: ProjectStatus; blocked?: boolean }) {
  return (
    <span className="inline-flex gap-1">
      <Badge tone={s === "finalizado" || s === "despachado" ? "green" : s === "suspendido" ? "slate" : "blue"}>{PROJECT_STATUS_LABELS[s]}</Badge>
      {blocked && <Badge tone="red">BLOQUEADO</Badge>}
    </span>
  );
}
