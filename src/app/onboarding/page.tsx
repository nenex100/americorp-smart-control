import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { OnboardingForm } from "@/features/auth/onboarding-form";
import { SITE } from "@/config/site";

export default async function OnboardingPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  if (profile.onboarding_completed) redirect("/");
  return (
    <main className="mx-auto max-w-lg p-4 py-10">
      <h1 className="text-2xl font-semibold">Bienvenido a {SITE.name}</h1>
      <p className="mb-6 mt-1 text-sm text-muted">
        Complete sus datos. Su cuenta quedará <strong>pendiente de aprobación</strong> por el Jefe de Taller,
        quien asignará su rol.
      </p>
      <OnboardingForm email={profile.email} defaultName={profile.full_name ?? ""} />
    </main>
  );
}
