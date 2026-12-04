"use client";
import { useActionState } from "react";
import { updateUserAccess } from "./actions";
import { Button, inputClass } from "@/components/ui/primitives";
import { ROLE_LABELS } from "@/config/labels";
import type { AppRole, UserStatus } from "@/types/domain";

/** canBeExecutive: correo corporativo verificado (o administrador técnico) → puede ser Jefe de Taller o Gerencia. */
export function UserAccessForm({ userId, role, status, canBeExecutive }: { userId: string; role: AppRole | null; status: UserStatus; canBeExecutive: boolean }) {
  const [state, action, pending] = useActionState(updateUserAccess, null);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        const fd = new FormData(e.currentTarget);
        if (fd.get("role") === "jefe" && !confirm("¿Otorgar privilegios de Jefe de Taller (administrador)?")) e.preventDefault();
        if (fd.get("status") !== "activo" && status === "activo" && !confirm("¿Revocar el acceso de este usuario?")) e.preventDefault();
      }}>
      <input type="hidden" name="user_id" value={userId} />
      <select name="role" defaultValue={role ?? "tecnico"} className={`${inputClass} w-48`} aria-label="Rol">
        {Object.entries(ROLE_LABELS).map(([v, l]) => {
          const executive = v === "jefe" || v === "gerencia";
          return <option key={v} value={v} disabled={executive && !canBeExecutive}>{l}{executive && !canBeExecutive ? " (requiere correo corporativo verificado)" : ""}</option>;
        })}
      </select>
      <select name="status" defaultValue={status === "pendiente" ? "activo" : status} className={`${inputClass} w-36`} aria-label="Estado">
        <option value="activo">Activo</option>
        <option value="suspendido">Suspendido</option>
        <option value="desactivado">Desactivado</option>
      </select>
      <Button type="submit" size="md" disabled={pending}>{status === "pendiente" ? "Aprobar" : "Guardar"}</Button>
      {state && <span className={`text-xs ${state.ok ? "text-emerald-600" : "text-red-600"}`} role="status">{state.ok ? state.message : state.error}</span>}
    </form>
  );
}
