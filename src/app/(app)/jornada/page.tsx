import { requireProfile } from "@/lib/auth";
import { loadJornada } from "@/repositories/jornada";
import { limaDateISO, formatDate } from "@/lib/format";
import { PageHeader } from "@/components/ui/primitives";
import { JornadaClient } from "@/features/jornada/jornada-client";
import { SITE } from "@/config/site";

export const metadata = { title: "Mi jornada" };

export default async function JornadaPage({ searchParams }: { searchParams: Promise<{ fecha?: string }> }) {
  const profile = await requireProfile();
  const { fecha } = await searchParams;
  const today = limaDateISO();
  const date = fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha) && fecha <= today ? fecha : today;
  const data = await loadJornada(profile.id, date);
  return (
    <>
      <PageHeader title="Mi jornada" subtitle={`${formatDate(date)} · Horario de referencia 08:30–18:00 (refrigerio 1 h)`} />
      <JornadaClient {...data} date={date} isToday={date === today}
        user={{ id: profile.id, name: profile.full_name ?? profile.email }} site={SITE.plant} />
    </>
  );
}
