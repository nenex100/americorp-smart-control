# Base de datos

PostgreSQL 15+ (Supabase). Migraciones en `supabase/migrations/`, en orden. Todas las fechas y horas se guardan como `timestamptz` (UTC) y se muestran en America/Lima. Las fechas operativas (día de trabajo) se calculan con `lima_date()`.

## Migraciones

| Archivo | Contenido |
|---|---|
| `…01_core.sql` | Tipos, `roles`, `permissions`, `profiles` (trigger desde `auth.users`), funciones de autorización, protección de privilegios, `bootstrap_first_admin`, `audit_logs` + `audit_trigger`, `system_settings`, `work_calendars`, `holidays` |
| `…02_projects.sql` | `clients`, `projects`, `project_members`, `panel_types`, `panels`, `production_stages`, `tasks` (jerarquía con `parent_id`), `task_assignments`, `task_dependencies`, `can_access_project`, `can_manage_project` |
| `…03_production.sql` | `daily_reports`, `time_entries` (restricción de exclusión anti-superposición), `progress_records`, `approvals`, `evidence_files`, RPC de Mi jornada y del flujo de aprobación, vista `v_time_entries` |
| `…04_urgents_notifications.sql` | `request_categories`, `sla_policies`, `urgent_counters`, `urgent_requests`, historial, comentarios, `request_escalations`, `work_constraints`, `notifications`, RPC de urgentes, `escalate_overdue_urgents()` |
| `…05_reference_data.sql` | Roles, permisos, 28 etapas, 20 categorías, SLA P1–P4, tipos de tablero, calendario 08:30–18:00, parámetros; publicación Realtime |
| `…06_storage.sql` | Bucket privado `evidence` (25 MB, tipos permitidos) y políticas |
| `…07_task_notifications.sql` | Notificación de actividad asignada y de cambios de estado de reportes |
| `…08_kanban_exports.sql` | RPC `set_task_status` (Kanban: «en progreso» solo desde Mi jornada, bloqueo con causa → `work_constraints`, bloqueos por urgente solo se liberan al solucionarlo) y `log_export` (auditoría de exportaciones) |

## Reglas implementadas en la base de datos

- **Horas sin superposición**: `EXCLUDE USING gist (user_id WITH =, tstzrange(started_at, coalesce(ended_at,'infinity')) WITH &&)`; un solo tramo abierto por trabajador (índice único parcial).
- **Cronómetro persistente**: el tramo abierto solo guarda `started_at`; el tiempo se calcula, nunca se acumula en el cliente.
- **Tramo máximo 16 h**: un tramo olvidado se cierra en el límite (`entry_close_time`).
- **Bloqueo por aprobación**: `time_entries` y `progress_records` no se pueden insertar, modificar ni borrar si su reporte no está en `borrador`/`observado` (trigger `enforce_report_lock`). No hay modificaciones silenciosas de registros enviados o aprobados.
- **Avance oficial**: `tasks.progress_approved` solo cambia al aprobar el reporte y nunca retrocede de forma silenciosa.
- **Idempotencia**: columnas `client_id uuid unique` en horas, avances, evidencias y urgentes; las RPC devuelven el registro existente ante un reintento.
- **Código de urgente**: `URG-AAAA-NNNN`, correlativo anual (año de Lima) con contador transaccional.
- **Escalamientos sin duplicados**: `unique (request_id, kind)`. Notificaciones sin duplicados: `unique (user_id, dedupe_key)`.
- **Auditoría**: triggers en proyectos, tableros, actividades, asignaciones, horas, avances, reportes, urgentes, perfiles y configuración. `audit_logs` sin permisos de UPDATE/DELETE para usuarios.
- **Tipos numéricos**: `numeric` para horas, avances, cantidades y presupuesto (nunca `float`).

## Funciones RPC expuestas a la app

`start_task`, `pause_current_task`, `report_progress`, `finish_task`, `add_manual_time_entry`, `submit_daily_report`, `review_daily_report`, `decide_daily_report`, `decide_daily_reports`, `create_urgent_request`, `update_urgent_request`, `add_urgent_comment`, `set_task_status`, `log_export`.

Solo administración (SQL Editor, revocadas para `authenticated`): `bootstrap_first_admin`, `escalate_overdue_urgents`, `notify_user`, `log_action`, `ensure_daily_report`.

## Tablas previstas para fases siguientes

Planificación: `planning_baselines`, `planning_baseline_items`, `task_templates`. Personal: `worker_skills`, `skill_assessments`, `work_schedules`, `attendance`, `absences`, `overtime_requests`. Materiales: `materials`, `project_materials`, `material_movements`, `material_requests`, `suppliers`, `purchase_orders`, `purchase_order_items`, `request_purchase_links`. Herramientas: `tools`, `tool_assignments`, `tool_movements`, `instruments`, `calibration_records`, `maintenance_records`. Calidad: `inspection_templates`, `inspection_items`, `inspections`, `inspection_results`, `fat_protocols`, `fat_test_items`, `fat_test_results`, `nonconformities`, `corrective_actions`, `panel_releases`. Documentos: `documents`, `document_versions`, `document_categories`. Costos: `project_budgets`, `panel_budgets`, `cost_categories`, `cost_entries`, `labor_rates`, `exchange_rates`. Notificaciones: `push_subscriptions`, `notification_deliveries`, `report_history`, `scheduled_job_runs`. Evidencias: `voice_notes`, `transcriptions`.

Se crearán progresivamente con migraciones nuevas; **nunca** se editan migraciones ya aplicadas en producción.

## Diagrama ER

Ver [FASE0_DISENO.md §9](FASE0_DISENO.md#9-diagrama-entidad-relación-fase-1).
