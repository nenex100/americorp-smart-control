# Instalación y despliegue

> Use cuentas de la empresa (Supabase, Google Cloud, Vercel, GitHub). No comparta claves por chat ni las suba al repositorio.

## 0. Requisitos locales
Node.js 20.9 o superior (probado con 22), npm, Git. Opcional: [Supabase CLI](https://supabase.com/docs/guides/cli) y PostgreSQL 16 para las pruebas de BD.

## 1. Supabase
1. Cree un proyecto (plan **Pro** para producción; región **South America (São Paulo)**).
2. Aplique las migraciones **en orden**:
   - Con CLI: `supabase link --project-ref <ref>` y luego `supabase db push`.
   - **O en un solo paso (recomendado para la instalación inicial):** SQL Editor → *New query* → pegue el contenido completo de `supabase/setup/instalar_todo.sql` → *Run*. Debe terminar sin errores (32 tablas en `public`). Ese archivo se regenera con `scripts/build-setup-sql.sh`.
3. Compruebe en *Storage* que existe el bucket privado `evidence`.
4. *Database → Replication*: la publicación `supabase_realtime` debe incluir `notifications`, `urgent_requests` y `time_entries` (la migración 05 la configura si existe).

## 2. Google OAuth
1. Google Cloud Console → *APIs y servicios → Pantalla de consentimiento* (tipo **Interno** si la empresa usa Google Workspace; así solo ingresan cuentas corporativas).
2. *Credenciales → Crear ID de cliente OAuth → Aplicación web*.
   - Orígenes autorizados: `https://<su-dominio>` y `http://localhost:3000`.
   - URI de redirección: `https://<ref>.supabase.co/auth/v1/callback`.
3. Supabase → *Authentication → Providers → Google*: pegue el Client ID y el Client Secret.
4. Supabase → *Authentication → URL Configuration*: Site URL = `https://<su-dominio>`; Redirect URLs = `https://<su-dominio>/auth/callback` y `http://localhost:3000/auth/callback`.
6. **Correo de verificación (obligatorio para Jefe y Gerencia):** Supabase → *Authentication → Emails → SMTP Settings* → active *Custom SMTP*. Opciones: (a) buzón corporativo Microsoft 365 (`smtp.office365.com`, puerto 587; el área de sistemas debe habilitar «SMTP AUTH» para ese buzón), o (b) una cuenta Gmail con «contraseña de aplicación» (`smtp.gmail.com`, 587). Luego *Sign In / Providers* → **Confirm email: activado**. Las credenciales SMTP se escriben solo en Supabase.
7. **Actualizaciones de una instalación existente:** ejecute en el SQL Editor, en orden y **por separado**, las migraciones nuevas (`…09_grants.sql`, `…10_rol_gerencia.sql` sola, luego `…11_gerencia_correo_corporativo.sql`).
5. **Publicar la app (cuentas Gmail, tipo Externo):** Google exige URL de página principal y de política de privacidad. Tras desplegar, en *Google Auth Platform → Información de la marca* complete página principal `https://<su-dominio>/login` y política de privacidad `https://<su-dominio>/privacidad` (página pública incluida en la app; revise su texto con el responsable de datos personales). Luego *Público → Publicar app*. Mientras tanto, en modo «Prueba», agregue los correos en *Usuarios de prueba* (máx. 100). No suba logotipo: obligaría a la verificación de Google.

## 3. Variables de entorno
Copie `.env.example` a `.env.local` (local) o configúrelas en Vercel → *Settings → Environment Variables*:

| Variable | Dónde se obtiene | ¿Secreta? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Settings → API | No |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Settings → API (anon / publishable) | No (protegida por RLS) |
| `NEXT_PUBLIC_SITE_URL` | Su dominio | No |

La Fase 1 **no** usa `service_role`. Fase 2 añadirá `RESEND_API_KEY` y las claves VAPID (solo servidor).

## 4. Ejecutar localmente
```bash
npm ci
npm run dev        # http://localhost:3000
```

## 5. Desplegar en Vercel
1. Importe el repositorio de GitHub en Vercel (Framework: Next.js).
2. Cargue las variables del paso 3 y despliegue.
3. Añada el dominio y actualice las URL de Google y Supabase.

## 6. Primer administrador
1. El futuro Jefe de Taller ingresa con Google y completa el registro (queda pendiente).
2. En el SQL Editor de Supabase:
   ```sql
   select bootstrap_first_admin('correo.del.jefe@empresa.com');
   ```
3. El Jefe vuelve a ingresar y aprueba a los demás desde **Personal y usuarios**. La función se niega a ejecutarse si ya existe un Jefe activo.

## 7. Escalamiento automático de urgentes
Opción recomendada (pg_cron): Supabase → *Integrations → Cron* → nuevo job cada 5 minutos:
```sql
select escalate_overdue_urgents();
```
Sin este job, los urgentes vencidos se siguen marcando como «VENCIDO» en pantalla, pero no se envía la notificación de escalamiento.

## 8. Datos de demostración (opcional, solo en un entorno de demostración)
Después de aprobar al menos un supervisor y un técnico, ejecute `supabase/seed_demo.sql` en el SQL Editor. Crea los proyectos [DEMO] NEXA, FAMESA, TÍA MARÍA y MARSA. **No lo ejecute en producción.**

## 9. Comprobación posterior al despliegue
- `/login` muestra el botón de Google; al ingresar, el usuario nuevo queda «Pendiente».
- En el celular (Chrome Android: menú → *Instalar app*; iOS Safari: *Compartir → Agregar a inicio*).
- Ejecute el flujo de [TESTING.md](TESTING.md#flujo-manual-de-aceptación-mvp).
