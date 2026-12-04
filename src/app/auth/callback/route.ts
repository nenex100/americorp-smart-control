import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Intercambia el código OAuth por la sesión (PKCE) y continúa al inicio según el estado del perfil. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const providerError = searchParams.get("error_description");
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}/`);
    console.error("auth/callback", error.code, error.message);
    return NextResponse.redirect(`${origin}/login?error=auth&detalle=${encodeURIComponent(error.code ?? error.message)}`);
  }
  return NextResponse.redirect(`${origin}/login?error=auth${providerError ? `&detalle=${encodeURIComponent(providerError)}` : ""}`);
}
