import { requireProfile } from "@/lib/auth";
import { Card, PageHeader } from "@/components/ui/primitives";
import { ROLE_LABELS } from "@/config/labels";
import { orNotIndicated } from "@/lib/format";

export default async function ProfilePage() {
  const p = await requireProfile();
  return (
    <>
      <PageHeader title="Mi perfil" />
      <Card className="max-w-lg">
        <dl className="text-sm">
          {([["Nombre", p.full_name], ["Correo", p.email], ["Rol", ROLE_LABELS[p.role]], ["Especialidad", p.specialty], ["Teléfono", p.phone]] as const).map(([k, v]) => (
            <div key={k} className="flex justify-between border-b border-border py-2"><dt className="text-muted">{k}</dt><dd className="font-medium">{orNotIndicated(v)}</dd></div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted">Para cambiar su rol o datos laborales, comuníquese con el Jefe de Taller. Indicadores personales: Fase 2.</p>
        <form action="/auth/signout" method="post" className="mt-4"><button className="text-sm font-medium text-red-600">Cerrar sesión</button></form>
      </Card>
    </>
  );
}
