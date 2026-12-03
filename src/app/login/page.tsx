import type { Metadata } from "next";
import { SITE } from "@/config/site";
import { GoogleSignIn } from "@/features/auth/google-sign-in";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { Alert } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Ingresar" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center bg-brand p-4">
      <div className="w-full max-w-sm rounded-2xl bg-card p-8 shadow-xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-lg bg-brand text-lg font-bold text-white">AC</div>
          <div>
            <h1 className="text-lg font-bold leading-tight">{SITE.name}</h1>
            <p className="text-xs text-muted">{SITE.subtitle}</p>
          </div>
        </div>
        <p className="mb-6 text-sm text-muted">
          Taller Eléctrico · {SITE.plant}. Ingrese con su cuenta de Google autorizada.
        </p>
        {error && <div className="mb-4"><Alert>No se pudo iniciar sesión. Intente nuevamente.</Alert></div>}
        {isSupabaseConfigured() ? (
          <GoogleSignIn />
        ) : (
          <Alert tone="yellow">Falta configurar Supabase (variables de entorno). Ver docs/DEPLOYMENT.md.</Alert>
        )}
        <p className="mt-6 text-center text-xs text-muted">{SITE.company}</p>
      </div>
    </main>
  );
}
