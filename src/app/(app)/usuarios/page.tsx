import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { ROLE_LABELS, USER_STATUS_LABELS } from "@/config/labels";
import { formatDateTime } from "@/lib/format";
import { UserAccessForm } from "@/features/auth/user-access-form";
import type { Profile } from "@/types/domain";

export default async function UsersPage() {
  const me = await requireProfile(["jefe"]);
  const supabase = await createClient();
  const [{ data }, { data: verif }] = await Promise.all([
    supabase.from("profiles").select("*").order("status").order("created_at", { ascending: false }),
    supabase.rpc("corporate_verification_status"),
  ]);
  const verified = new Set(((verif ?? []) as { user_id: string; corporate_verified: boolean }[]).filter((v) => v.corporate_verified).map((v) => v.user_id));
  const users = ((data ?? []) as (Profile & { is_technical_admin?: boolean })[]).map((u) => ({ ...u, corporateVerified: verified.has(u.id) }));
  const pending = users.filter((u) => u.status === "pendiente");
  const others = users.filter((u) => u.status !== "pendiente");

  return (
    <>
      <PageHeader title="Personal y usuarios" subtitle="Aprobación de cuentas, roles y revocación de accesos" />
      <Card className="mb-6">
        <h2 className="mb-3 font-semibold">Pendientes de aprobación ({pending.length})</h2>
        {pending.length === 0 ? <EmptyState title="No hay solicitudes pendientes" /> : (
          <ul className="divide-y divide-border">
            {pending.map((u) => <UserRow key={u.id} u={u} isMe={u.id === me.id} />)}
          </ul>
        )}
      </Card>
      <Card>
        <h2 className="mb-3 font-semibold">Usuarios ({others.length})</h2>
        <ul className="divide-y divide-border">
          {others.map((u) => <UserRow key={u.id} u={u} isMe={u.id === me.id} />)}
        </ul>
      </Card>
    </>
  );
}

function UserRow({ u, isMe }: { u: Profile & { corporateVerified: boolean; is_technical_admin?: boolean }; isMe: boolean }) {
  return (
    <li className="flex flex-col gap-3 py-3 lg:flex-row lg:items-center">
      <div className="min-w-0 flex-1">
        <p className="font-medium">{u.full_name ?? "Sin nombre"} {isMe && <Badge>Usted</Badge>}</p>
        <p className="truncate text-sm text-muted">{u.email}</p>
        <p className="text-xs text-muted">
          Solicita: {u.requested_position ?? "—"} · Especialidad: {u.specialty ?? "—"} · Tel.: {u.phone ?? "—"} · Registro: {formatDateTime(u.created_at)}
        </p>
        <div className="mt-1 flex gap-1">
          <Badge tone={u.status === "activo" ? "green" : u.status === "pendiente" ? "orange" : "red"}>{USER_STATUS_LABELS[u.status]}</Badge>
          {u.role && <Badge tone="blue">{ROLE_LABELS[u.role]}</Badge>}
          {!u.onboarding_completed && <Badge tone="yellow">Registro incompleto</Badge>}
          {u.corporateVerified && <Badge tone="green">Correo corporativo verificado</Badge>}
          {u.is_technical_admin && <Badge>Administrador técnico</Badge>}
        </div>
      </div>
      {!isMe && <UserAccessForm userId={u.id} role={u.role} status={u.status} canBeExecutive={u.corporateVerified || !!u.is_technical_admin} />}
    </li>
  );
}
