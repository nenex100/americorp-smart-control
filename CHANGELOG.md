# Registro de cambios

## [0.1.0] — 03/12/2026 — Fase 0 + Fase 1 (MVP)
### Añadido
- Documento de diseño de la Fase 0 y documentación de continuidad.
- Esquema PostgreSQL con RLS (7 migraciones): usuarios y roles, proyectos, tableros, actividades, horas sin superposición, avances, reportes diarios, aprobaciones, evidencias, urgentes con SLA y escalamiento, notificaciones, auditoría.
- App Next.js 16: ingreso con Google, registro y aprobación, proyectos, tableros, Mi jornada (cronómetro persistente y registro manual), fotos con marca de agua, urgentes, aprobaciones, dashboard, notificaciones en tiempo real, auditoría, configuración, modo oscuro, PWA básica.
- Pruebas: 42 unitarias, 40 verificaciones SQL del flujo MVP, prueba de humo E2E; CI en GitHub Actions.
- Datos de demostración identificados (`supabase/seed_demo.sql`).
