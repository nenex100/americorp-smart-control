"use client";
import { useActionState } from "react";
import { decideReports } from "./actions";
import { Alert, Button, inputClass } from "@/components/ui/primitives";

/** Barra de decisión: aplica a los reportes marcados (checkbox name="report_ids", form="approvals-form"). */
export function DecisionBar({ role }: { role: "jefe" | "supervisor" }) {
  const [state, action, pending] = useActionState(decideReports, null);
  return (
    <form id="approvals-form" action={action} className="sticky top-16 z-10 mb-4 space-y-2 rounded-xl border border-border bg-card p-3 shadow-sm"
      onSubmit={(e) => {
        const btn = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        const n = document.querySelectorAll('input[name="report_ids"]:checked').length;
        if (!n) { e.preventDefault(); alert("Seleccione al menos un reporte"); return; }
        if (!confirm(`¿${btn?.textContent} ${n} reporte(s)?`)) e.preventDefault();
      }}>
      <div className="flex flex-wrap items-center gap-2">
        <input name="comment" className={`${inputClass} min-w-60 flex-1`} placeholder="Comentario (obligatorio para observar / rechazar)" aria-label="Comentario" />
        {role === "supervisor" ? (
          <>
            <Button name="decision" value="validar" variant="success" disabled={pending}>Validar</Button>
            <Button name="decision" value="observar" variant="secondary" disabled={pending}>Observar</Button>
          </>
        ) : (
          <>
            <Button name="decision" value="aprobar" variant="success" disabled={pending}>Aprobar</Button>
            <Button name="decision" value="observar" variant="secondary" disabled={pending}>Observar</Button>
            <Button name="decision" value="rechazar" variant="danger" disabled={pending}>Rechazar</Button>
          </>
        )}
      </div>
      {state && !state.ok && <Alert>{state.error}</Alert>}
      {state?.ok && <Alert tone="green">{state.message}</Alert>}
    </form>
  );
}
