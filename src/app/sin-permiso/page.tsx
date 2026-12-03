import Link from "next/link";
export default function NoPermission() {
  return (
    <main className="grid min-h-dvh place-items-center p-4 text-center">
      <div>
        <h1 className="text-xl font-semibold">Sin permiso</h1>
        <p className="mt-2 text-sm text-muted">Su rol no tiene acceso a esta sección.</p>
        <Link href="/" className="mt-4 inline-block text-sm font-medium text-accent">Volver al inicio</Link>
      </div>
    </main>
  );
}
