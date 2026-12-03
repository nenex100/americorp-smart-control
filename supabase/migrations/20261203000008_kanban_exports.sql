-- Fase 2 (bloque 1): cambio de estado de actividades desde el Kanban y auditoría de exportaciones.
-- Migración aditiva: no modifica ni elimina datos existentes.

-- ---------------------------------------------------------------------------
-- RPC: cambio de estado de una actividad por Jefe/Supervisor (Kanban)
-- Reglas:
--  * "En progreso" solo lo inicia el trabajador desde Mi jornada (registra horas).
--  * No se mueve una actividad con un tramo de tiempo en curso.
--  * Bloquear exige causa y abre una restricción de producción (work_constraints).
--  * Una actividad bloqueada por un urgente se libera al solucionar el urgente.
--  * "Completada" no modifica el avance aprobado: el indicador oficial sigue dependiendo de aprobaciones.
-- ---------------------------------------------------------------------------
create or replace function set_task_status(p_task uuid, p_status task_status, p_cause text default null)
returns void language plpgsql security definer set search_path = public as $$
declare t record; v_urgent text;
begin
  perform assert_active();
  select id, project_id, panel_id, status into t from tasks where id = p_task for update;
  if t.id is null or not can_manage_project(t.project_id) then raise exception 'No autorizado'; end if;
  if t.status = p_status then return; end if;
  if p_status = 'en_progreso' then
    raise exception 'Solo el trabajador inicia la actividad desde Mi jornada';
  end if;
  if exists (select 1 from time_entries e where e.task_id = p_task and e.ended_at is null) then
    raise exception 'Hay un trabajador con la actividad en curso; debe pausarla primero';
  end if;

  if t.status = 'bloqueada' then
    select u.code into v_urgent from work_constraints w join urgent_requests u on u.id = w.urgent_request_id
     where w.task_id = p_task and w.resolved_at is null limit 1;
    if v_urgent is not null then
      raise exception 'Bloqueada por el urgente %; se libera al solucionarlo', v_urgent;
    end if;
    update work_constraints set resolved_at = now() where task_id = p_task and resolved_at is null;
  end if;

  if p_status = 'bloqueada' then
    if coalesce(length(trim(p_cause)), 0) < 3 then raise exception 'Indique la causa del bloqueo'; end if;
    insert into work_constraints(project_id, panel_id, task_id, cause)
    values (t.project_id, t.panel_id, p_task, trim(p_cause));
  end if;

  update tasks set status = p_status,
    completed_at = case when p_status = 'completada' then now() else null end
  where id = p_task;
end $$;
revoke all on function set_task_status(uuid, task_status, text) from public, anon;
grant execute on function set_task_status(uuid, task_status, text) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: registrar una exportación en la auditoría (quién, qué, filtros, filas)
-- ---------------------------------------------------------------------------
create or replace function log_export(p_kind text, p_format text, p_rows integer, p_filters jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform assert_active();
  if p_kind not in ('urgentes','horas','reportes','actividades') or p_format not in ('xlsx','csv') then
    raise exception 'Exportación no válida';
  end if;
  insert into audit_logs(actor_id, entity, entity_id, action, new_value)
  values (auth.uid(), 'exportacion', p_kind, 'export',
          jsonb_build_object('formato', p_format, 'filas', p_rows, 'filtros', coalesce(p_filters, '{}'::jsonb)));
end $$;
revoke all on function log_export(text, text, integer, jsonb) from public, anon;
grant execute on function log_export(text, text, integer, jsonb) to authenticated;
