# Guía para continuar el desarrollo (Claude / agentes)

Antes de programar en una sesión nueva:
1. Lea este archivo y `docs/PROJECT_STATUS.md`.
2. Revise `git log`, `supabase/migrations/` y las funcionalidades existentes.
3. Continúe desde la «Próxima actividad» de PROJECT_STATUS. **No reconstruya la app desde cero.**

## Reglas del proyecto
- Idioma de la UI y de la documentación: español (Perú). Zona horaria America/Lima; fechas DD/MM/AAAA (`src/lib/format.ts`).
- La autorización real vive en PostgreSQL: toda tabla nueva lleva RLS; las transiciones críticas se hacen con RPC `SECURITY DEFINER` y `set search_path = public`.
- Nunca edite una migración ya aplicada; cree una nueva. No ejecute migraciones destructivas sin aprobación.
- Server Actions: `requireProfile()` → Zod → Supabase con la sesión del usuario. No use `service_role` en la app.
- No invente datos técnicos (NO INDICADO), resultados FAT ni criterios eléctricos. N/D cuando falten datos.
- Indicadores oficiales = datos aprobados. Nada se aprueba, compra ni libera automáticamente.
- Next.js 16: `middleware` ahora es `src/proxy.ts`; lea `node_modules/next/dist/docs/` antes de usar APIs nuevas.
- Después de cada bloque: `npm run typecheck && npm run lint && npm test && npm run build` y `scripts/test-db.sh` si cambia SQL; actualice `docs/PROJECT_STATUS.md` y `CHANGELOG.md`. Commits pequeños y descriptivos.
- No declare pruebas aprobadas sin ejecutarlas.
