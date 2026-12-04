# Registro de decisiones (ADR resumido)

| # | Fecha | Decisión | Motivo / alternativa descartada |
|---|---|---|---|
| D-001 | 03/12/2026 | Monolito modular Next.js + Supabase | Menor costo operativo; microservicios descartados por innecesarios para ≤ 50 usuarios. |
| D-002 | 03/12/2026 | Reglas críticas en PostgreSQL (RLS + RPC SECURITY DEFINER) | La autorización no depende del frontend; se puede probar con SQL. |
| D-003 | 03/12/2026 | `cacheComponents` desactivado en `next.config.ts` | Todo el contenido depende de la sesión y RLS; evita envolver cada lectura de cookies en Suspense. Reevaluar si se agrega contenido público. |
| D-004 | 03/12/2026 | `time_entries` es la fuente única de horas (sin tabla `activity_sessions` separada) | Cada tramo Iniciar→Pausar es un registro: evita duplicar horas entre sesión y registro. |
| D-005 | 03/12/2026 | Un `daily_report` por trabajador y día agrupa horas y avances | Simplifica el flujo de aprobación y bloquea cambios tras el envío. |
| D-006 | 03/12/2026 | Componentes UI propios con Tailwind en lugar de la CLI de shadcn/ui | Menos dependencias; mismas convenciones (variantes, accesibilidad). Se puede migrar a shadcn más adelante. |
| D-007 | 03/12/2026 | Formularios con Server Actions + `useActionState` + Zod; React Hook Form diferido | Los formularios de la Fase 1 son simples; RHF se incorporará en los formularios dinámicos (FAT, BOM) si aporta. |
| D-008 | 03/12/2026 | Subida de fotos directa del navegador a Storage (ruta `{user_id}/…`) y registro con RLS | Evita pasar archivos grandes por funciones serverless (límite de tamaño de cuerpo). |
| D-009 | 03/12/2026 | Primer administrador mediante `bootstrap_first_admin()` en el SQL Editor | Ningún usuario puede autoasignarse privilegios desde la app; la función se niega si ya existe un Jefe activo. |
| D-010 | 03/12/2026 | SLA en tiempo calendario en la Fase 1 | El cálculo por horario de atención requiere el calendario de la Fase 2 (asistencia). Documentado en KNOWN_ISSUES. |
| D-011 | 03/12/2026 | Revocación efectiva por estado del perfil, no por expiración del token | RLS consulta `profiles.status` en cada solicitud: suspender corta el acceso a los datos de inmediato. |
| D-012 | 03/12/2026 | Paleta de gráficos validada (azul #257de0 / naranja #f47230) | Separación suficiente para daltonismo; el modo oscuro tiene sus propios tonos. |
| D-013 | 03/12/2026 | Revisión del supervisor **opcional** (`approval.require_supervisor_review = false`), confirmado por el Jefe de Taller | El Jefe puede aprobar directamente; el supervisor puede validar u observar antes si lo desea. Se cambia en Configuración. |
| D-014 | 03/12/2026 | Identidad visual con el logotipo oficial de AMERICORP; azul de marca #0B3B7B (tomado del logo) | Reemplaza el azul provisional #142E49 en el menú, el login y la PWA. |
| D-015 | 03/12/2026 | Exportaciones generadas en el servidor (Route Handler) con la sesión del usuario | RLS decide qué filas salen; nunca se usa `service_role`. Cada exportación se registra en la auditoría con filtros y número de filas. CSV con BOM y protección contra fórmulas. |
| D-016 | 03/12/2026 | Kanban sin «iniciar» manual: «en progreso» solo lo pone el trabajador desde Mi jornada | Evita actividades «en curso» sin horas registradas. «Completada» desde el Kanban no cambia el avance aprobado. |
| D-017 | 03/12/2026 | Pareto de restricciones sobre `work_constraints` (bloqueos manuales y por urgentes), por eventos u horas bloqueadas | Las horas bloqueadas son tiempo calendario, no horas-hombre; las HH perdidas se muestran aparte (horas de «espera» aprobadas). |
| D-018 | 04/12/2026 | Permisos explícitos (`GRANT`) para `authenticated` en la migración 09 | Los proyectos Supabase nuevos no conceden privilegios automáticos; sin ellos el usuario no podía leer su perfil. RLS sigue siendo la barrera real. El stub de pruebas ya no concede privilegios por defecto. |
| D-019 | 04/12/2026 | Rol **Gerencia** de solo lectura | Lee todo (excepto notificaciones y preferencias ajenas) y exporta; triggers `zz_deny_gerencia_write` rechazan cualquier escritura aunque una política lo permitiera. |
| D-020 | 04/12/2026 | Jefe de Taller y Gerencia exigen correo `@americorpservicios.com` **verificado** (`email_confirmed_at`), salvo el administrador técnico creado con `bootstrap_first_admin` | Petición del desarrollador: la empresa usa Microsoft 365, así que la verificación es el correo de confirmación de Supabase (requiere SMTP propio y «Confirm email» activo). |
| D-021 | 04/12/2026 | Ingreso adicional con correo y contraseña | Para quienes no usan Google (p. ej. cuentas Outlook corporativas). Sin «olvidé mi contraseña» hasta tener SMTP propio. |
