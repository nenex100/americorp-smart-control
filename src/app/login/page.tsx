import Link from "next/link";
import type { Metadata } from "next";
import Image from "next/image";
import { SITE } from "@/config/site";
import { GoogleSignIn } from "@/features/auth/google-sign-in";
import { PasswordAuth } from "@/features/auth/password-auth";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { Alert } from "@/components/ui/primitives";
import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";

export const metadata: Metadata = { title: "Ingresar" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; detalle?: string }> }) {
  const { error, detalle } = await searchParams;
  // Con sesión iniciada no tiene sentido mostrar el ingreso: continúa al flujo normal (registro, pendiente o inicio).
  if (isSupabaseConfigured() && (await getCurrentProfile())) redirect("/");
  return (
    <main className="grid min-h-dvh place-items-center bg-brand p-4">
      <div className="w-full max-w-sm rounded-2xl bg-card p-8 shadow-xl">
        <div className="-mx-8 -mt-8 mb-6 rounded-t-2xl bg-[#0B3B7B] px-8 py-6">
          <Image src="/brand/americorp-logo.png" alt="AMERICORP — Ingeniería y Medio Ambiente" width={687} height={173} priority unoptimized className="h-auto w-full" />
        </div>
        <h1 className="text-lg font-bold leading-tight">{SITE.name}</h1>
        <p className="mb-4 text-xs text-muted">{SITE.subtitle}</p>
        <p className="mb-6 text-sm text-muted">
          Taller Eléctrico · {SITE.plant}. Ingrese con Google o con su correo y contraseña.
        </p>
        {error && <div className="mb-4"><Alert>No se pudo iniciar sesión. Intente nuevamente.{detalle ? <span className="mt-1 block text-xs opacity-80">Detalle técnico: {detalle.slice(0, 160)}</span> : null}</Alert></div>}
        {isSupabaseConfigured() ? (
          <>
            <GoogleSignIn />
            <div className="my-5 flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-border" />o con correo y contraseña<span className="h-px flex-1 bg-border" /></div>
            <PasswordAuth />
          </>
        ) : (
          <Alert tone="yellow">Falta configurar Supabase (variables de entorno). Ver docs/DEPLOYMENT.md.</Alert>
        )}
        <p className="mt-6 text-center text-xs text-muted">{SITE.company} · <Link href="/privacidad" className="underline">Política de privacidad</Link></p>
      </div>
    </main>
  );
}
