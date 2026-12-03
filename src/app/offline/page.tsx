export const metadata = { title: "Sin conexión" };
export default function Offline() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="max-w-sm">
        <h1 className="text-xl font-semibold">Sin conexión a internet</h1>
        <p className="mt-2 text-sm text-muted">
          No se puede cargar esta pantalla. Los registros y urgentes <b>no se envían</b> sin conexión en esta versión.
          Si tiene una emergencia, comuníquela por teléfono o radio.
        </p>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- recarga completa intencional */}
        <a href="/" className="mt-4 inline-block font-medium text-accent">Reintentar</a>
      </div>
    </main>
  );
}
