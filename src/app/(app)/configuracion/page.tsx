import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardTitle, PageHeader } from "@/components/ui/primitives";
import { ApprovalSettingForm, CategoryForm, SlaForm } from "@/features/settings/forms";

export default async function SettingsPage() {
  await requireProfile(["jefe"]);
  const supabase = await createClient();
  const [{ data: settings }, { data: sla }, { data: cats }] = await Promise.all([
    supabase.from("system_settings").select("key, value"),
    supabase.from("sla_policies").select("*").order("priority"),
    supabase.from("request_categories").select("id, name, is_safety").order("sort_order"),
  ]);
  const require = settings?.find((s) => s.key === "approval.require_supervisor_review")?.value === true;
  return (
    <>
      <PageHeader title="Configuración" subtitle="Parámetros del taller" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardTitle>Flujo de aprobación</CardTitle><ApprovalSettingForm require={require} /></Card>
        <Card><CardTitle>Tiempos objetivo de urgentes (SLA)</CardTitle>
          <div className="space-y-3">{(sla ?? []).map((s) => <SlaForm key={s.priority} priority={s.priority} first={s.first_response_minutes} resolution={s.resolution_minutes} />)}</div>
        </Card>
        <Card className="lg:col-span-2"><CardTitle>Categorías de urgentes</CardTitle>
          <p className="mb-3 text-sm text-muted">{(cats ?? []).map((c) => c.name + (c.is_safety ? " (seguridad)" : "")).join(" · ")}</p>
          <CategoryForm />
        </Card>
      </div>
    </>
  );
}
