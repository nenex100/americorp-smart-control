import "server-only";

const PAGE = 1000; // límite por solicitud de PostgREST en Supabase
const MAX_ROWS = 20000;

/** Recorre todas las páginas de una consulta (las filas siguen limitadas por RLS). */
export async function fetchAll<T>(make: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await make(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) break;
  }
  return out;
}

