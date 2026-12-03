import Link from "next/link";
export default function NotFound() {
  return (
    <main className="grid min-h-[60dvh] place-items-center p-6 text-center">
      <div><h1 className="text-xl font-semibold">No encontrado</h1>
        <p className="mt-2 text-sm text-muted">El registro no existe o no tiene permiso para verlo.</p>
        <Link href="/" className="mt-4 inline-block text-sm font-medium text-accent">Volver al inicio</Link></div>
    </main>
  );
}
