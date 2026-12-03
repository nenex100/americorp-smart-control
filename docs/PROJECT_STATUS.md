# Estado del proyecto

## Última actualización: 03/12/2026

**Fase actual:** Fase 1 — MVP operativo. Código completo y probado localmente; **pendiente**: configurar Supabase/Google/Vercel y ejecutar el flujo de aceptación real (F1-16).

### Módulos completados (Fase 1)
Autenticación Google · registro y aprobación · 4 roles con RLS · proyectos · tableros · actividades y asignaciones · Mi jornada (tiempo real + manual) · horas por tipo y extra · fotos con marca de agua · reporte diario y aprobación (individual y masiva, revisión intermedia configurable) · urgentes con SLA, escalamiento e historial · notificaciones internas en tiempo real · dashboard básico · auditoría · configuración (SLA, categorías, flujo de aprobación) · PWA básica.

### Parciales
- Escalamiento: función lista; falta programar pg_cron en el proyecto.
- Pestañas del proyecto: Cronograma, Materiales, Calidad, Costos, Documentos e Historial por proyecto llegan con sus fases.

### Pendientes
Fases 2–5 (ver ROADMAP.md).

### Migraciones
`20261203000001` a `20261203000007` (aún no aplicadas en ningún Supabase).

### Pruebas
Unitarias 42/42 ✅ · BD 40 verificaciones ✅ · humo E2E 17/17 ✅ · typecheck/lint/build ✅. No ejecutadas: pruebas con Supabase real.

### Errores abiertos
Ninguno conocido. Limitaciones en KNOWN_ISSUES.md.

### Decisiones
D-001 a D-012 (DECISIONS.md).

### Próxima actividad
1. Conectar GitHub a Claude (claude.ai/connect-github), crear el repositorio privado `americorp-smart-control` e instalar la app de Claude en él; luego subir el código.
2. Crear el proyecto Supabase (Pro, São Paulo), aplicar las migraciones y configurar Google OAuth.
3. Desplegar en Vercel y ejecutar el flujo manual de TESTING.md en una PC y un celular.
4. Corregir lo que aparezca y cerrar la Fase 1. Luego, iniciar la Fase 2 (push y correo primero, por ser críticos para los urgentes).

### Historial
| Fecha | Bloque | Resultado |
|---|---|---|
| 03/12/2026 | Fase 0 + implementación Fase 1 | Diseño, esquema BD con RLS y pruebas, app completa del MVP, documentación |
| 03/12/2026 | Identidad visual + instalación | Logo oficial, iconos PWA, SQL de instalación en un paso (probado: 32 tablas); revisión del supervisor confirmada como opcional |
