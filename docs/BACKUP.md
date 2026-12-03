# Respaldo y restauración

## Qué respaldar
| Elemento | Dónde está | Cómo se respalda |
|---|---|---|
| Código fuente, migraciones, configuración PWA | GitHub (repositorio privado) | `git clone --mirror` periódico + ZIP descargable desde GitHub |
| Base de datos PostgreSQL | Supabase | Copias diarias automáticas (Pro, 7 días) + volcado propio semanal |
| Fotografías y archivos | Supabase Storage, bucket `evidence` | Sincronización semanal a un almacenamiento de la empresa |
| Configuración (SLA, categorías, parámetros) | Tablas `system_settings`, `sla_policies`, `request_categories` | Incluidas en el volcado de la BD |
| Secretos | Vercel / Supabase / Google Cloud | Gestor de contraseñas de la empresa (nunca en git) |

## Volcado de la base de datos
Cadena de conexión: Supabase → *Connect* → *Session pooler* (copiarla en una variable de entorno, no en archivos).
```bash
pg_dump "$SUPABASE_DB_URL" --schema=public --no-owner --no-privileges -Fc -f acsc_$(date +%F).dump
```
Para incluir los usuarios de Auth use `supabase db dump` (CLI) con las opciones de roles y datos según la documentación vigente.

## Respaldo de Storage
Con la CLI de Supabase (`supabase storage cp -r ss:///evidence ./backup/evidence --experimental`) o con cualquier cliente compatible con S3 (Storage → *S3 connection*). Guarde los archivos fuera de Supabase.

## Restauración verificable
1. Cree un proyecto Supabase vacío (prueba de restauración).
2. Aplique `supabase/migrations/*` (la estructura) o restaure directamente el volcado:
   `pg_restore --no-owner --no-privileges -d "$RESTORE_DB_URL" acsc_AAAA-MM-DD.dump`
3. Suba los archivos del bucket `evidence` respetando las rutas.
4. Verifique: cantidad de proyectos, tableros, `time_entries` y `urgent_requests` igual que el origen; abra 3 fotos al azar desde la app; inicie sesión con un usuario de prueba.
5. Registre la fecha y el resultado de la prueba en `docs/PROJECT_STATUS.md`. Recomendado: una prueba trimestral.

## Copia local del código
```bash
git clone <url-del-repo-privado> americorp-smart-control
```
O GitHub → *Code → Download ZIP*. El ZIP no contiene secretos (los `.env*` están excluidos por `.gitignore`).
