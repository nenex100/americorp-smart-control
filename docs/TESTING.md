# Pruebas

| Suite | Comando | Qué cubre | Último resultado (03/12/2026) |
|---|---|---|---|
| Unitarias (Vitest) | `npm test` | Cronómetro, superposición, SLA, avance ponderado, N/D, fechas Lima, validaciones Zod, marca de agua | ✅ **58/58 pasaron** (incluye exportación, Pareto, Kanban y registro con contraseña) |
| Base de datos (SQL) | `PGHOST=… scripts/test-db.sh` | Migraciones completas + flujo MVP con RLS real por rol (64 verificaciones: Kanban, exportaciones, permisos explícitos, Gerencia de solo lectura y correo corporativo verificado; el stub ya no concede privilegios automáticos) | ✅ **Pasó** en PostgreSQL 16 local con un stub de `auth` |
| Humo E2E (Playwright) | `npm run build && npm start` y luego `npm run test:e2e` | Rutas protegidas → /login (escritorio y móvil), manifest, SW, iconos, página offline, cabeceras de seguridad | ✅ **23/23 pasaron** (incluye /privacidad y reenvío del código OAuth) |
| Tipos y lint | `npm run typecheck && npm run lint` | TypeScript estricto + ESLint (reglas React/Next) | ✅ Sin errores |
| Build | `npm run build` | Compilación de producción (28 rutas) | ✅ |

**No ejecutado aún**: pruebas contra un proyecto Supabase real (Google OAuth real, Storage, Realtime) porque no hay credenciales en este entorno. Ver la tabla de aceptación.

## Criterios de aceptación del MVP (sección 47)

Leyenda: ✅ verificado por prueba automatizada · 🟡 implementado, pendiente de verificar con Supabase real · ❌ no implementado

| # | Criterio | Estado | Evidencia |
|---|---|---|---|
| 1 | Inicio de sesión con Google | 🟡 | Flujo OAuth implementado; perfil creado por trigger ✅ (SQL) |
| 2 | Jefe aprueba la cuenta | ✅ BD / 🟡 UI | `flow_test.sql`: aprobación, rol, autobloqueo del Jefe |
| 3 | Jefe crea proyecto | ✅ BD / 🟡 UI | Supervisor no puede crear (RLS) ✅ |
| 4 | Jefe crea tablero | ✅ BD / 🟡 UI | |
| 5 | Jefe o Supervisor asigna actividad | ✅ BD / 🟡 UI | Supervisor no asigna fuera de su proyecto ✅ |
| 6 | Técnico consulta su actividad | ✅ BD / 🟡 UI | Ve solo su actividad y su proyecto ✅ |
| 7 | Técnico inicia el trabajo | ✅ BD / 🟡 UI | Inicio idempotente ✅ |
| 8 | Técnico registra fotografías | ✅ BD (registro) / 🟡 Storage | Marca de agua ✅ (unitaria) |
| 9 | Técnico registra avance | ✅ BD / 🟡 UI | |
| 10 | Técnico emite un urgente | ✅ BD / 🟡 UI | Código URG, bloqueo de actividad ✅ |
| 11 | Jefe recibe la alerta | ✅ notificación en BD / 🟡 Realtime | |
| 12 | Jefe registra la solución | ✅ BD / 🟡 UI | Solución obligatoria ✅ |
| 13 | Técnico confirma la solución | ✅ BD / 🟡 UI | |
| 14 | Técnico finaliza la actividad | ✅ BD / 🟡 UI | |
| 15 | Técnico envía su reporte | ✅ BD / 🟡 UI | Bloqueo posterior de registros ✅ |
| 16 | Supervisor revisa | ✅ BD / 🟡 UI | |
| 17 | Jefe aprueba | ✅ BD / 🟡 UI | No hay doble aprobación ✅ |
| 18 | Dashboard actualiza indicadores | ✅ avance aprobado 0→100 / 🟡 UI | |
| 19 | Registros permanecen almacenados | ✅ | Auditoría inalterable ✅ |
| 20 | Usuario sin permiso no ve información ajena | ✅ | Técnico ajeno: 0 tareas, horas, evidencias, urgentes, reportes, auditoría |

**El MVP no se considera terminado** hasta completar el flujo manual siguiente en el Supabase real, en una computadora y en un celular.

## Flujo manual de aceptación (MVP)
Use 3 cuentas de Google: Jefe, Supervisor y Técnico (y opcionalmente una cuarta como «ajena»).
1. Las cuatro ingresan y completan el registro → todas «Pendiente».
2. `bootstrap_first_admin` para el Jefe → el Jefe aprueba: Supervisor, Técnico y Técnico ajeno.
3. Jefe: Proyectos → Nuevo (supervisor asignado) → pestaña Tableros → Nuevo tablero.
4. Supervisor: proyecto → Actividades → crear y asignar al Técnico con ponderación 100.
5. Técnico (celular): Inicio → Mi jornada → ve la actividad → Iniciar → cierre y reabra la app: el cronómetro sigue.
6. Tomar foto (cámara posterior) → «Foto guardada en servidor» → la foto aparece con marca de agua en la pestaña Fotografías del Jefe.
7. Registrar avance 50 %.
8. REPORTAR URGENTE (P1, bloquea, actividad) en menos de 30 s → el Jefe ve la alerta en tiempo real.
9. Jefe: Recibido → Asignado (Almacén) → Solucionado con texto → el Técnico recibe la notificación → Confirmar solución.
10. Técnico: Reanudar → Finalizar → Cierre diario → Enviar.
11. Supervisor: Aprobaciones → Validar. Jefe: Aprobar.
12. Dashboard: avance aprobado del proyecto = 100 %; horas aprobadas > 0.
13. Técnico ajeno: no ve el proyecto, la actividad, las fotos ni el urgente (pruebe también abrir la URL directa del urgente → «No encontrado»).

## Pendientes de la lista de la sección 41
Se cubrirán en sus fases: notificaciones push (2), errores de correo (2), sincronización offline (5), importaciones inválidas (3), cálculos de productividad completos (2), restricciones de liberación FAT (4).

## Flujo manual de la Fase 2 (bloque 1)
1. Proyecto → Actividades → Kanban: mover una actividad a «Pausada»; intentar moverla a «En progreso» (debe explicarlo y no moverla).
2. Bloquear una actividad eligiendo una causa → aparece en /restricciones como abierta; moverla a «Pendiente» → queda resuelta.
3. Crear un urgente que bloquee una actividad → en el Kanban no se puede desbloquear; al solucionarlo pasa a «Pausada».
4. /urgentes → «Excel» y «CSV» con un filtro aplicado: el archivo respeta el filtro; con un técnico solo salen sus urgentes.
5. /aprobaciones → exportar reportes y horas aprobadas; /auditoria muestra cada exportación.
6. /restricciones: alternar «N.º de eventos» / «Horas bloqueadas» y filtrar por proyecto.
