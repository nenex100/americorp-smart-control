"use client";
import { ActionForm } from "@/components/ui/action-form";
import { inputClass } from "@/components/ui/primitives";
import { addCategory, saveApprovalSetting, saveSla } from "./actions";

export function ApprovalSettingForm({ require }: { require: boolean }) {
  return (
    <ActionForm action={saveApprovalSetting} submitLabel="Guardar">
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="require" value="on" defaultChecked={require} />
        Exigir validación del supervisor antes de la aprobación del Jefe</label>
    </ActionForm>
  );
}

export function SlaForm({ priority, first, resolution }: { priority: string; first: number; resolution: number | null }) {
  return (
    <ActionForm action={saveSla} submitLabel="Guardar" className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="priority" value={priority} />
      <span className="w-10 font-bold">{priority}</span>
      <label className="text-xs">1.ª respuesta (min)<input name="first" type="number" min={1} defaultValue={first} className={`${inputClass} w-28`} /></label>
      <label className="text-xs">Solución (min)<input name="resolution" type="number" min={1} defaultValue={resolution ?? ""} className={`${inputClass} w-28`} /></label>
    </ActionForm>
  );
}

export function CategoryForm() {
  return (
    <ActionForm action={addCategory} submitLabel="Agregar categoría" resetOnSuccess className="flex flex-wrap items-center gap-2">
      <input name="name" className={`${inputClass} w-64`} placeholder="Nueva categoría" required aria-label="Nombre de la categoría" />
      <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="is_safety" value="on" /> Es de seguridad</label>
    </ActionForm>
  );
}
