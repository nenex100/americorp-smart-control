import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { USER_STATUS_LABELS } from "@/config/labels";
import { Card } from "@/components/ui/primitives";

export default async function PendingPage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  if (profile.status === "activo" && profile.role) redirect("/");
  const msg = profile.status === "pendiente"
    ? "Su solicitud fue registrada. El Jefe de Taller debe aprobar su cuenta y asignarle un rol."
    : "Su acceso no está habilitado. Comuníquese con el Jefe de Taller.";
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <Card className="max-w-md text-center">
        <p className="text-sm font-medium uppercase tracking-wide text-muted">Estado: {USER_STATUS_LABELS[profile.status]}</p>
        <h1 className="mt-2 text-xl font-semibold">{profile.full_name ?? profile.email}</h1>
        <p className="mt-3 text-sm text-muted">{msg}</p>
        <form action="/auth/signout" method="post" className="mt-6">
          <button className="text-sm font-medium text-accent">Cerrar sesión</button>
        </form>
      </Card>
    </main>
  );
}
