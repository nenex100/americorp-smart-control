"use client";
import { useActionState } from "react";
import { completeOnboarding } from "./actions";
import { Alert, Button, Card, Field, inputClass } from "@/components/ui/primitives";

export function OnboardingForm({ email, defaultName }: { email: string; defaultName: string }) {
  const [state, action, pending] = useActionState(completeOnboarding, null);
  const fe = state && !state.ok ? state.fieldErrors : undefined;
  return (
    <Card>
      <form action={action} className="space-y-4">
        <Field label="Correo electrónico"><input className={inputClass} value={email} disabled readOnly /></Field>
        <Field label="Nombres y apellidos" name="full_name" required error={fe?.full_name?.[0]}>
          <input id="full_name" name="full_name" className={inputClass} defaultValue={defaultName} required autoComplete="name" />
        </Field>
        <Field label="Cargo solicitado" name="requested_position" required error={fe?.requested_position?.[0]}
          hint="El rol definitivo lo asigna el Jefe de Taller. Jefe de Taller y Gerencia deben registrarse con su correo corporativo @americorpservicios.com y confirmarlo.">
          <select id="requested_position" name="requested_position" className={inputClass} required defaultValue="">
            <option value="" disabled>Seleccione…</option>
            <option>Jefe de Taller</option><option>Gerencia</option><option>Supervisor</option><option>Técnico</option><option>Practicante</option><option>Otro</option>
          </select>
        </Field>
        <Field label="Especialidad" name="specialty" required error={fe?.specialty?.[0]}>
          <input id="specialty" name="specialty" className={inputClass} placeholder="Ej.: Cableado de control, PLC…" required />
        </Field>
        <Field label="Número de contacto (opcional)" name="phone" error={fe?.phone?.[0]}>
          <input id="phone" name="phone" className={inputClass} inputMode="tel" autoComplete="tel" />
        </Field>
        {state && !state.ok && <Alert>{state.error}</Alert>}
        <Button type="submit" disabled={pending} className="w-full">{pending ? "Guardando…" : "Enviar solicitud"}</Button>
      </form>
    </Card>
  );
}
