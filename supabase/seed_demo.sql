-- ===========================================================================
-- DATOS DE DEMOSTRACIÓN — NO SON INFORMACIÓN EMPRESARIAL REAL
-- Todos los registros llevan is_demo = true y el prefijo [DEMO].
-- Ejecutar SOLO en un proyecto Supabase de demostración, desde el SQL Editor,
-- DESPUÉS de que el Jefe y al menos un técnico/supervisor hayan iniciado sesión y
-- sido aprobados. Para producción NO ejecute este archivo.
-- Limpieza: scripts al final (comentados).
-- ===========================================================================
do $$
declare
  v_jefe uuid := (select id from profiles where role = 'jefe' and status = 'activo' limit 1);
  v_sup uuid := (select id from profiles where role = 'supervisor' and status = 'activo' limit 1);
  v_tec uuid := (select id from profiles where role = 'tecnico' and status = 'activo' limit 1);
  v_pra uuid := (select id from profiles where role = 'practicante' and status = 'activo' limit 1);
  r record; v_client uuid; v_project uuid; v_panel uuid; i int := 0;
begin
  if v_jefe is null then raise exception 'Primero configure el Jefe de Taller (bootstrap_first_admin)'; end if;
  for r in select * from (values
      ('NEXA', 'DEMO-NEXA-01', 'Tableros de fuerza y control — planta concentradora', 'en_fabricacion'::project_status, 'alta'::priority_level, 35),
      ('FAMESA', 'DEMO-FAMESA-01', 'CCM y tableros de distribución', 'en_ingenieria', 'media', 10),
      ('TÍA MARÍA', 'DEMO-TIAMARIA-01', 'Tableros de variadores para bombeo', 'pendiente_materiales', 'critica', 20),
      ('MARSA', 'DEMO-MARSA-01', 'Tableros de automatización PLC', 'en_pruebas_fat', 'media', 80)
    ) as t(client, code, name, status, prio, planned)
  loop
    i := i + 1;
    insert into clients(name, is_demo) values ('[DEMO] ' || r.client, true)
      on conflict (name) do update set is_demo = true returning id into v_client;
    insert into projects(internal_code, name, client_id, supervisor_id, manager_id, status, priority, planned_progress,
      start_date, contract_due_date, budgeted_hours, planned_panel_count, is_demo, notes)
    values (r.code, '[DEMO] ' || r.name, v_client, v_sup, v_jefe, r.status, r.prio, r.planned,
      current_date - 20, current_date + (10 * i), 400 * i, 2, true, 'DATO DE DEMOSTRACIÓN')
    on conflict (internal_code) do nothing returning id into v_project;
    continue when v_project is null;
    if v_sup is not null then insert into project_members values (v_project, v_sup) on conflict do nothing; end if;
    for j in 1..2 loop
      insert into panels(project_id, internal_code, tag, description, due_date, status, is_demo)
      values (v_project, r.code || '-TB' || j, 'DEMO-TG-0' || j, 'Tablero ficticio de demostración', current_date + (10 * i), r.status, true)
      returning id into v_panel;
      insert into tasks(project_id, panel_id, stage_id, title, responsible_id, estimated_hours, weight, priority, planned_start, planned_end)
      values
        (v_project, v_panel, 7, '[DEMO] Montaje de equipos', coalesce(v_tec, v_jefe), 16, 30, 'media', current_date - 2, current_date + 2),
        (v_project, v_panel, 11, '[DEMO] Cableado de fuerza', coalesce(v_tec, v_jefe), 24, 40, 'alta', current_date, current_date + 5),
        (v_project, v_panel, 13, '[DEMO] Rotulado', coalesce(v_pra, v_tec, v_jefe), 8, 30, 'baja', current_date + 3, current_date + 6);
    end loop;
  end loop;
end $$;

-- Limpieza de demostración (ejecutar manualmente si se requiere; elimina solo is_demo):
-- delete from task_assignments where task_id in (select t.id from tasks t join projects p on p.id = t.project_id where p.is_demo);
-- (Las horas/urgentes vinculados a tareas demo deben eliminarse antes; ver docs/DEPLOYMENT.md)
