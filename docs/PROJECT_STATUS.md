# Estado del proyecto

## Última actualización: 03/12/2026

**Fase actual:** Fase 1 — MVP operativo, código completo y probado localmente; **pendiente**: configurar Supabase/Google/Vercel y ejecutar el flujo de aceptación real (F1-16).
Mientras tanto se adelantó el **bloque 1 de la Fase 2** (sin servicios externos): exportaciones, Kanban y restricciones/Pareto. La Fase 1 sigue sin cerrarse formalmente hasta su aceptación real.

### Módulos completados (Fase 1)
Autenticación Google · registro y aprobación · 4 roles con RLS · proyectos · tableros · actividades y asignaciones · Mi jornada (tiempo real + manual) · horas por tipo y extra · fotos con marca de agua · reporte diario y aprobación (individual y masiva, revisión intermedia configurable) · urgentes con SLA, escalamiento e historial · notificaciones internas en tiempo real · dashboard básico · auditoría · configuración (SLA, categorías, flujo de aprobación) · PWA básica.

### Adelantado de la Fase 2
Exportaciones XLSX/CSV (urgentes, horas, reportes, actividades) con auditoría · Kanban de actividades · restricciones de producción con Pareto.

### Parciales
- Escalamiento: función lista; falta programar pg_cron en el proyecto.
- Pestañas del proyecto: Cronograma, Materiales, Calidad, Costos, Documentos e Historial por proyecto llegan con sus fases.

### Pendientes
Fases 2–5 (ver ROADMAP.md).

### Migraciones
`20261203000001` a `20261204000011` (aún no aplicadas en ningún Supabase).

### Pruebas
Unitarias 53/53 ✅ · BD 48 verificaciones ✅ · humo E2E 21/21 ✅ · typecheck/lint/build ✅. No ejecutadas: pruebas con Supabase real.

### Errores abiertos
Ninguno conocido. Limitaciones en KNOWN_ISSUES.md.

### Decisiones
D-001 a D-021 (DECISIONS.md).

### Próxima actividad
1. Crear el repositorio privado `nenex100/americorp-smart-control` (vacío) e instalar la app de Claude en él; subir el código desde `americorp-smart-control.bundle` (todo el historial).
2. Crear el proyecto Supabase (Pro, São Paulo), aplicar las migraciones y configurar Google OAuth.
3. Desplegar en Vercel y ejecutar el flujo manual de TESTING.md en una PC y un celular.
4. Corregir lo que aparezca y cerrar la Fase 1. Luego, continuar la Fase 2: push y correo (críticos para urgentes), horas extra, asistencia, Gantt/Curva S, reporte semanal.

### Historial
| Fecha | Bloque | Resultado |
|---|---|---|
| 03/12/2026 | Fase 0 + implementación Fase 1 | Diseño, esquema BD con RLS y pruebas, app completa del MVP, documentación |
| 03/12/2026 | Identidad visual + instalación | Logo oficial, iconos PWA, SQL de instalación en un paso (probado: 32 tablas); revisión del supervisor confirmada como opcional |
| 03/12/2026 | Fase 2 bloque 1 | Exportaciones XLSX/CSV auditadas, Kanban con reglas en BD, restricciones y Pareto; migración 08 |
| 04/12/2026 | Puesta en línea | Repositorio en GitHub, Supabase + Google + Vercel; corrección de permisos e ingreso; correo y contraseña; rol Gerencia y correo corporativo verificado |
