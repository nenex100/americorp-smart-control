# Matriz de roles y permisos

La autorización se aplica en **tres capas**; la que manda es la base de datos:

1. **UI**: menús y botones según el rol (solo comodidad, no seguridad).
2. **Servidor**: `requireProfile([...roles])` en páginas y Server Actions.
3. **PostgreSQL**: Row Level Security en todas las tablas + funciones RPC que validan rol, asignación y estado. Un usuario `pendiente`, `suspendido` o `desactivado` no ve ni modifica nada, aunque su sesión de Google siga vigente.

Leyenda: ✅ permitido · 🔸 limitado (ver nota) · ❌ no permitido · F*n* = fase futura

| Acción | Jefe | Supervisor | Técnico | Practicante | Dónde se aplica |
|---|---|---|---|---|---|
| Aprobar usuarios, asignar rol, suspender o revocar | ✅ | ❌ | ❌ | ❌ | trigger `protect_profile_privileges` + RLS `profiles` |
| Editar sus datos personales | ✅ | ✅ | ✅ | ✅ | RLS (rol/estado/correo protegidos) |
| **Gerencia**: ver dashboard, proyectos, tableros, producción, urgentes, restricciones, auditoría y exportar | ✅ | ❌ | ❌ | ❌ | Rol `gerencia`: políticas `gerencia_read` + triggers `zz_deny_gerencia_write` (no escribe nada) |
| Asignar rol Jefe de Taller o Gerencia | ✅ (solo a cuentas con correo @americorpservicios.com verificado) | ❌ | ❌ | ❌ | trigger `profiles_zz_corporate_roles` |
| Cambiar estado de actividades en el Kanban | ✅ | ✅ (sus proyectos) | ❌ | ❌ | RPC `set_task_status` (`can_manage_project`) |
| Ver restricciones de producción y Pareto | ✅ | ✅ (sus proyectos) | ❌ | ❌ | `requireProfile` + RLS `work_constraints` |
| Exportar urgentes y horas (XLSX/CSV) | ✅ | ✅ | ✅ (solo lo propio) | ✅ (solo lo propio) | `/api/exportar` con la sesión del usuario → RLS; auditado con `log_export` |
| Exportar reportes diarios y actividades | ✅ | ✅ | ❌ | ❌ | `EXPORT_ROLES` + RLS |
| Crear/editar proyectos y tableros | ✅ | ❌ | ❌ | ❌ | RLS `projects`/`panels` (`is_jefe`) |
| Ver proyectos | Todos | 🔸 los suyos¹ | 🔸 los asignados² | 🔸 los asignados² | `can_access_project` |
| Crear y asignar actividades | ✅ | 🔸 en sus proyectos¹ | ❌ | ❌ | `can_manage_project` |
| Ver actividades | Todas | 🔸 de sus proyectos | 🔸 solo asignadas | 🔸 solo asignadas | RLS `tasks` |
| Iniciar/pausar/finalizar, registrar avance y horas | ✅ | ✅ | ✅ | ✅ | RPC: solo actividades asignadas (`is_task_assignee`) |
| Tomar y subir fotografías | ✅ | ✅ | ✅ | ✅ | Storage: carpeta `{user_id}/`; RLS `evidence_files` |
| Ver fotografías | Todas | 🔸 de sus proyectos | 🔸 propias | 🔸 propias | RLS `evidence_files` + Storage |
| Enviar reporte diario | ✅ | ✅ | ✅ | ✅ | `submit_daily_report` (solo el propio) |
| Revisión intermedia (validar/observar) | ✅ | 🔸 de su equipo³ | ❌ | ❌ | `review_daily_report` |
| Aprobación definitiva / rechazo | ✅ | ❌ | ❌ | ❌ | `decide_daily_report` (`is_jefe`) |
| Aprobar su propio trabajo | ❌ | ❌ | ❌ | ❌ | verificado en las RPC |
| Reportar urgentes | ✅ | ✅ | ✅ | ✅ | `create_urgent_request` |
| Ver urgentes | Todos | 🔸 de sus proyectos + taller general | 🔸 propios | 🔸 propios | RLS `urgent_requests` |
| Gestionar urgentes (asignar, solucionar, cerrar, reabrir) | ✅ | 🔸 de sus proyectos y taller general | ❌ | ❌ | `can_manage_urgent` |
| Confirmar solución / «el problema continúa» | — | — | ✅ (los propios) | ✅ (los propios) | `update_urgent_request` |
| Dashboard | General | Operativo (datos que RLS le permite) | ❌ (Inicio personal) | ❌ | `requireProfile` + RLS |
| Auditoría | ✅ | ❌ | ❌ | ❌ | RLS `audit_logs`; nadie la modifica |
| Configuración (SLA, categorías, flujo de aprobación) | ✅ | ❌ | ❌ | ❌ | RLS (`is_jefe`) |
| Costos | ✅ (F3) | ❌ | ❌ | ❌ | F3 |
| Liberar tableros, aprobar resultados FAT | ✅ (F4) | 🔸 registrar pruebas (F4) | 🔸 registrar mediciones (F4) | 🔸 registrar mediciones, no aprobar (F4) | F4 |

¹ Proyectos donde es `supervisor_id` o miembro (`project_members`).
² Un técnico pasa a ser miembro del proyecto automáticamente al recibir una actividad.
³ Trabajadores que comparten un proyecto que el supervisor supervisa o integra.

## Tabla `role_permissions`

Los códigos de permiso (`users.manage`, `reports.approve`, `urgent.manage`…) están sembrados en la migración `20261203000005_reference_data.sql` como documentación consultable y para usos futuros (`has_permission()`). En la Fase 1 las políticas usan las funciones de rol explícitas de arriba, que son más fáciles de auditar.
