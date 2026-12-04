"use client";
import { useActionState, useState } from "react";
import { signInWithPassword, signUpWithPassword } from "./password-actions";
import { Alert, Button, Field, inputClass } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";

/** Ingreso y registro con correo y contraseña (alternativa a Google). */
export function PasswordAuth() {
  const [mode, setMode] = useState<"ingresar" | "registrar">("ingresar");
  return (
    <div>
      <div className="mb-4 grid grid-cols-2 rounded-lg bg-slate-100 p-1 text-sm dark:bg-slate-800" role="tablist">
        {([["ingresar", "Ingresar"], ["registrar", "Crear cuenta"]] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={mode === k} onClick={() => setMode(k)}
            className={cn("rounded-md py-1.5 font-medium", mode === k ? "bg-card shadow-sm" : "text-muted")}>{l}</button>
        ))}
      </div>
      {mode === "ingresar" ? <SignInForm /> : <SignUpForm />}
    </div>
  );
}

function SignInForm() {
  const [state, action, pending] = useActionState(signInWithPassword, null);
  const fe = (k: string) => (state && !state.ok ? state.fieldErrors?.[k]?.[0] : undefined);
  return (
    <form action={action} className="space-y-3">
      <Field label="Correo electrónico" name="email" error={fe("email")}>
        <input id="email" name="email" type="email" autoComplete="email" required className={inputClass} />
      </Field>
      <Field label="Contraseña" name="password" error={fe("password")}>
        <input id="password" name="password" type="password" autoComplete="current-password" required className={inputClass} />
      </Field>
      {state && !state.ok && <Alert>{state.error}</Alert>}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Ingresando…" : "Ingresar"}</Button>
      <p className="text-xs text-muted">¿Olvidó su contraseña? Solicite al Jefe de Taller que la restablezca.</p>
    </form>
  );
}

function SignUpForm() {
  const [state, action, pending] = useActionState(signUpWithPassword, null);
  const fe = (k: string) => (state && !state.ok ? state.fieldErrors?.[k]?.[0] : undefined);
  if (state?.ok) return <Alert tone="green">{state.message}</Alert>;
  return (
    <form action={action} className="space-y-3">
      <Field label="Nombres y apellidos" name="full_name" required error={fe("full_name")}>
        <input id="full_name" name="full_name" autoComplete="name" required minLength={5} className={inputClass} />
      </Field>
      <Field label="Correo electrónico" name="su_email" required error={fe("email")}>
        <input id="su_email" name="email" type="email" autoComplete="email" required className={inputClass} />
      </Field>
      <Field label="Contraseña" name="su_password" required hint="Mínimo 8 caracteres, con letras y números." error={fe("password")}>
        <input id="su_password" name="password" type="password" autoComplete="new-password" required minLength={8} className={inputClass} />
      </Field>
      <Field label="Repita la contraseña" name="password_confirm" required error={fe("password_confirm")}>
        <input id="password_confirm" name="password_confirm" type="password" autoComplete="new-password" required className={inputClass} />
      </Field>
      {state && !state.ok && <Alert>{state.error}</Alert>}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Creando cuenta…" : "Crear cuenta"}</Button>
      <p className="text-xs text-muted">Su cuenta quedará pendiente hasta que el Jefe de Taller la apruebe y le asigne un rol.</p>
    </form>
  );
}
