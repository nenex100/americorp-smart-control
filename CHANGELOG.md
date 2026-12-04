# Registro de cambios

## [0.3.0] — 04/12/2026 — Puesta en línea
### Corregido
- Ingreso con Google devolvía al login: los proyectos Supabase nuevos no conceden permisos automáticos (migración 09 con permisos explícitos; pruebas ahora reproducen ese entorno).
- El código OAuth se perdía si Supabase volvía a la Site URL.
### Añadido
- Registro e ingreso con correo y contraseña.
- Rol **Gerencia** (solo lectura) y regla de correo corporativo verificado para Jefe de Taller y Gerencia (migraciones 10 y 11).
- Política de privacidad pública (`/privacidad`).
- Despliegue en Vercel + Supabase + Google OAuth.

## [0.2.0] — 03/12/2026 — Fase 2, bloque 1
### Añadido
- Exportaciones XLSX y CSV de urgentes, horas-hombre, reportes diarios y actividades (`/api/exportar/…`), respetando filtros y permisos (RLS); cada exportación queda en auditoría.
- Kanban de actividades por proyecto (arrastrar o «Mover a»), con reglas en la base de datos (`set_task_status`).
- Restricciones de producción (`/restricciones`): Pareto de causas por eventos u horas bloqueadas, restricciones abiertas, horas de espera aprobadas y urgentes por categoría con cumplimiento de 1.ª respuesta.
- Migración `20261203000008_kanban_exports.sql` (aditiva).
### Pruebas
- 53 unitarias, 48 verificaciones SQL, 21 de humo E2E.

## [0.1.1] — 03/12/2026
### Añadido
- Logotipo oficial de AMERICORP en el login y el menú lateral; iconos de la PWA generados a partir del logo.
- `supabase/setup/instalar_todo.sql`: instalación de la base de datos en un solo paso (generado con `scripts/build-setup-sql.sh`).
### Cambiado
- Azul de marca #0B3B7B (del logotipo).
- Revisión del supervisor confirmada como opcional (valor por defecto).

## [0.1.0] — 03/12/2026 — Fase 0 + Fase 1 (MVP)
### Añadido
- Documento de diseño de la Fase 0 y documentación de continuidad.
- Esquema PostgreSQL con RLS (7 migraciones): usuarios y roles, proyectos, tableros, actividades, horas sin superposición, avances, reportes diarios, aprobaciones, evidencias, urgentes con SLA y escalamiento, notificaciones, auditoría.
- App Next.js 16: ingreso con Google, registro y aprobación, proyectos, tableros, Mi jornada (cronómetro persistente y registro manual), fotos con marca de agua, urgentes, aprobaciones, dashboard, notificaciones en tiempo real, auditoría, configuración, modo oscuro, PWA básica.
- Pruebas: 42 unitarias, 40 verificaciones SQL del flujo MVP, prueba de humo E2E; CI en GitHub Actions.
- Datos de demostración identificados (`supabase/seed_demo.sql`).
