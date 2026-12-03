# Arquitectura

Resumen y diagrama: [FASE0_DISENO.md §2–3](FASE0_DISENO.md#2-arquitectura-recomendada).

## Capas y responsabilidades
| Capa | Carpeta | Regla |
|---|---|---|
| Rutas / pantallas | `src/app` | Componen la UI; leen datos con el cliente de servidor (RLS). |
| Componentes | `src/components` | Presentación pura y reutilizable. |
| Módulos | `src/features/<módulo>` | `actions.ts` (Server Actions: validación Zod → RPC/consulta) + formularios cliente. |
| Lectura de datos | `src/repositories` | Consultas compartidas entre páginas. |
| Validaciones | `src/validations` | Esquemas Zod (también se prueban de forma unitaria). |
| Cálculos | `src/lib/time.ts`, `src/lib/metrics.ts` | Funciones puras probadas (cronómetro, superposición, SLA, avance ponderado). |
| Servicios | `src/services` | Procesamiento en cliente (marca de agua con Canvas). |
| Autorización | `supabase/migrations` | RLS + RPC `SECURITY DEFINER` con `search_path` fijo. |

## Flujo de una acción (ejemplo: Iniciar actividad)
1. El técnico pulsa «Iniciar»: el formulario envía `task_id` y un `client_id` (UUID generado en el dispositivo).
2. Server Action `startTask`: `requireProfile()` → Zod → `supabase.rpc('start_task')` con la sesión del usuario.
3. `start_task` verifica que el usuario esté activo y asignado, cierra el tramo abierto si lo hay, crea el tramo y actualiza el estado. Si el `client_id` ya existe, devuelve el registro existente.
4. Los triggers auditan; `revalidatePath` refresca la pantalla.

## Sesión
`src/proxy.ts` (antes `middleware`, renombrado en Next 16) refresca los tokens de Supabase y redirige a `/login` si no hay sesión. La verificación de rol y estado se hace en cada página (`requireProfile`) y en la BD.

## Tiempo real
`NotificationBell` se suscribe a `INSERT` en `notifications` filtrado por `user_id`; Realtime aplica RLS. Ante una notificación crítica, el celular vibra (si lo soporta) y se refresca la vista.

## PWA
`app/manifest.ts`, `public/sw.js` (registrado solo en producción). Estrategia: las navegaciones siempre van a la red y, sin red, muestran `/offline`; los recursos estáticos usan caché primero. **No** se guardan en caché respuestas con datos de negocio. El modo offline con IndexedDB y la sincronización llegan en la Fase 5.

## Escalabilidad
- Hasta ~50 usuarios basta una instancia Micro/Small de Supabase.
- Índices en claves foráneas y estados; las vistas usan `security_invoker`.
- Se pueden añadir módulos con nuevas migraciones y carpetas `features/` sin reconstruir lo existente.
