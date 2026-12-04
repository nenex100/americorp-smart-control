import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/config/site";

export const metadata: Metadata = { title: `Política de privacidad · ${SITE.name}` };

/** Página pública (requerida por Google para publicar la pantalla de consentimiento OAuth).
 *  Borrador operativo: debe ser revisado por el área legal / responsable de datos personales de la empresa. */
export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 text-sm leading-relaxed">
      <h1 className="text-2xl font-semibold">Política de privacidad</h1>
      <p className="mt-1 text-muted">{SITE.name} · {SITE.company} · Taller Eléctrico, {SITE.plant} (Lima, Perú)</p>

      <h2 className="mt-6 text-base font-semibold">1. Para qué es esta aplicación</h2>
      <p>Es una herramienta interna de {SITE.company} para gestionar la producción del taller eléctrico: actividades, horas-hombre, evidencias fotográficas, requerimientos urgentes y aprobaciones. Solo pueden usarla las personas autorizadas por la empresa.</p>

      <h2 className="mt-6 text-base font-semibold">2. Datos que se tratan</h2>
      <ul className="ml-5 list-disc space-y-1">
        <li><b>De su cuenta de Google:</b> nombre, correo electrónico e identificador de cuenta. No se accede a su correo, contactos, archivos ni otros servicios de Google.</li>
        <li><b>Datos que usted ingresa:</b> cargo, especialidad, teléfono (opcional), actividades, horas trabajadas, avances, reportes diarios, comentarios y requerimientos.</li>
        <li><b>Fotografías</b> que usted toma o adjunta como evidencia de trabajo, con fecha, hora y datos del proyecto.</li>
        <li><b>Registros de auditoría:</b> quién hizo cada cambio y cuándo.</li>
      </ul>
      <p className="mt-2">La aplicación <b>no realiza seguimiento permanente</b> ni geolocalización continua: solo registra la información que usted inicia o envía.</p>

      <h2 className="mt-6 text-base font-semibold">3. Finalidad</h2>
      <p>Planificar y controlar la producción, calcular horas-hombre e indicadores, atender requerimientos urgentes, aprobar reportes y mantener la trazabilidad de los trabajos. Los datos no se venden ni se usan con fines publicitarios.</p>

      <h2 className="mt-6 text-base font-semibold">4. Quién puede ver la información</h2>
      <p>El acceso depende del rol asignado por la empresa (Jefe de Taller, Supervisor, Técnico, Practicante) y se controla en la base de datos. Cada trabajador ve su propia información y la de los proyectos en los que participa.</p>

      <h2 className="mt-6 text-base font-semibold">5. Almacenamiento y proveedores</h2>
      <p>La información se almacena en la plataforma Supabase y la aplicación se publica en Vercel, que actúan como proveedores de infraestructura. El ingreso se realiza con Google. Las comunicaciones viajan cifradas (HTTPS) y las fotografías se guardan en un almacenamiento privado.</p>

      <h2 className="mt-6 text-base font-semibold">6. Conservación</h2>
      <p>Los datos se conservan mientras sean necesarios para la gestión de los proyectos y las obligaciones de la empresa. Al retirarse un usuario, su acceso se revoca y sus registros históricos se mantienen por trazabilidad.</p>

      <h2 className="mt-6 text-base font-semibold">7. Sus derechos</h2>
      <p>De acuerdo con la Ley N.º 29733, Ley de Protección de Datos Personales del Perú, y su reglamento, puede solicitar el acceso, rectificación, cancelación u oposición al tratamiento de sus datos dirigiéndose al Jefe de Taller o al área responsable de datos personales de {SITE.company}.</p>

      <h2 className="mt-6 text-base font-semibold">8. Cambios</h2>
      <p>Esta política puede actualizarse; la versión vigente estará siempre publicada en esta página.</p>

      <p className="mt-8 text-xs text-muted">Última actualización: 04/12/2026.</p>
      <Link href="/login" className="mt-4 inline-block font-medium text-accent">Ir al ingreso</Link>
    </main>
  );
}
