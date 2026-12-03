"use client";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { Alert, Button } from "./primitives";
import type { ActionResult } from "@/types/domain";

type Action = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;

/** Formulario genérico para Server Actions con mensajes de error/éxito y errores por campo. */
export function ActionForm({ action, children, submitLabel, pendingLabel = "Guardando…", resetOnSuccess, className, confirmMessage, submitVariant }:
  { action: Action; children: ReactNode | ((fieldError: (k: string) => string | undefined) => ReactNode); submitLabel: string; pendingLabel?: string;
    resetOnSuccess?: boolean; className?: string; confirmMessage?: string; submitVariant?: "primary" | "danger" | "success" | "secondary" }) {
  const [state, formAction, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok && resetOnSuccess) ref.current?.reset(); }, [state, resetOnSuccess]);
  const fe = (k: string) => (state && !state.ok ? state.fieldErrors?.[k]?.[0] : undefined);
  return (
    <form ref={ref} action={formAction} className={className ?? "space-y-4"}
      onSubmit={(e) => { if (confirmMessage && !confirm(confirmMessage)) e.preventDefault(); }}>
      {typeof children === "function" ? children(fe) : children}
      {state && !state.ok && <Alert>{state.error}</Alert>}
      {state?.ok && state.message && <Alert tone="green">{state.message}</Alert>}
      <Button type="submit" disabled={pending} variant={submitVariant}>{pending ? pendingLabel : submitLabel}</Button>
    </form>
  );
}
