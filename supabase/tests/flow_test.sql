-- Prueba de integración del flujo MVP (criterios 1–20) a nivel de base de datos.
-- Ejecutar con scripts/test-db.sh sobre PostgreSQL local con auth_stub.sql.
\set ON_ERROR_STOP 1
set client_min_messages = notice;

create or replace function pg_temp.as_user(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p::text, ''), false);
  execute 'set role authenticated';
end $$;
create or replace function pg_temp.expect_error(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin execute p_sql;
  exception when others then
    if sqlerrm ilike '%' || p_like || '%' then raise notice 'OK (error esperado): %', sqlerrm; return; end if;
    raise exception 'Error inesperado: % (esperaba %)', sqlerrm, p_like;
  end;
  raise exception 'Se esperaba un error "%" en: %', p_like, p_sql;
end $$;
create or replace function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin if not cond then raise exception 'FALLÓ: %', msg; end if; raise notice 'OK: %', msg; end $$;

-- 1. Usuarios inician sesión con Google (simulado: inserción en auth.users → trigger crea perfil)
insert into auth.users(id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','jefe@demo.pe','{"full_name":"Jefe Demo"}'),
 ('00000000-0000-0000-0000-00000000000b','super@demo.pe','{"full_name":"Supervisor Demo"}'),
 ('00000000-0000-0000-0000-00000000000c','tec@demo.pe','{"full_name":"Técnico Demo"}'),
 ('00000000-0000-0000-0000-00000000000d','tec2@demo.pe','{"full_name":"Técnico Ajeno"}'),
 ('00000000-0000-0000-0000-00000000000e','prac@demo.pe','{"full_name":"Practicante Demo"}');
select pg_temp.check((select count(*) = 5 from profiles where status = 'pendiente'), 'perfiles creados como pendientes');

-- Primer administrador mediante procedimiento seguro
select bootstrap_first_admin('jefe@demo.pe');
select pg_temp.expect_error($$select bootstrap_first_admin('super@demo.pe')$$, 'Ya existe');

-- Usuario pendiente no ve nada ni puede auto-asignarse rol
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from profiles where id = auth.uid()) = 1, 'usuario nuevo lee su propio perfil (permisos explícitos)');
select pg_temp.check((select count(*) from projects) = 0, 'pendiente no ve proyectos');
select pg_temp.expect_error($$update profiles set role='jefe', status='activo' where id=auth.uid()$$, 'No autorizado');
update profiles set full_name = 'Técnico Demo', specialty = 'Cableado', onboarding_completed = true where id = auth.uid();
select pg_temp.expect_error($$select start_task(gen_random_uuid())$$, 'no activo');
reset role;

-- 2. Jefe aprueba cuentas
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
update profiles set role='supervisor', status='activo' where email='super@demo.pe';
update profiles set role='tecnico', status='activo' where email in ('tec@demo.pe','tec2@demo.pe');
update profiles set role='practicante', status='activo' where email='prac@demo.pe';
select pg_temp.expect_error($$update profiles set role='tecnico' where id=auth.uid()$$, 'propio acceso');

-- 3–4. Jefe crea proyecto y tablero
insert into clients(id, name, is_demo) values ('10000000-0000-0000-0000-000000000001','[DEMO] NEXA', true);
insert into projects(id, internal_code, name, client_id, supervisor_id, is_demo)
values ('20000000-0000-0000-0000-000000000001','DEMO-NEXA-01','[DEMO] Tableros NEXA',
        '10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b', true);
insert into projects(id, internal_code, name, is_demo)
values ('20000000-0000-0000-0000-000000000002','DEMO-MARSA-01','[DEMO] Tableros MARSA', true);
insert into panels(id, project_id, internal_code, tag, is_demo)
values ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','DEMO-TB-001','TG-01', true);
reset role;

-- Supervisor no puede crear proyectos pero sí asignar actividades en su proyecto
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.expect_error($$insert into projects(internal_code, name) values ('X','X')$$, 'row-level security');
-- 5. Supervisor asigna actividad
insert into tasks(id, project_id, panel_id, stage_id, title, responsible_id, estimated_hours, weight)
values ('40000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',
        '30000000-0000-0000-0000-000000000001', 11, 'Cableado de fuerza TG-01',
        '00000000-0000-0000-0000-00000000000c', 8, 40);
select pg_temp.expect_error($$insert into tasks(project_id, title) values ('20000000-0000-0000-0000-000000000002','X')$$, 'row-level security');
reset role;

-- 6–9. Técnico consulta, inicia, registra avance
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from tasks) = 1, 'técnico ve solo su actividad');
select pg_temp.check((select count(*) from projects) = 1, 'técnico ve solo su proyecto');
select start_task('40000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001');
select pg_temp.check((select start_task('40000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001'))
  = (select id from time_entries where client_id='50000000-0000-0000-0000-000000000001'), 'inicio idempotente');
select pg_temp.check((select status from tasks where id='40000000-0000-0000-0000-000000000001') = 'en_progreso', 'actividad en progreso');
-- Superposición: registro manual que choca con el tramo en curso
select pg_temp.expect_error($$select add_manual_time_entry('40000000-0000-0000-0000-000000000001',
  now() - interval '5 minutes', now() + interval '1 minute', 'productiva', false, 'dup')$$, 'superpone');
select report_progress('40000000-0000-0000-0000-000000000001', 50, 10, 'Mitad del cableado');
insert into evidence_files(project_id, panel_id, task_id, capture_mode, original_path, processed_path, mime_type, size_bytes)
values ('20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001',
        'camara', '00000000-0000-0000-0000-00000000000c/2026/12/a-original.jpg', '00000000-0000-0000-0000-00000000000c/2026/12/a-processed.jpg', 'image/jpeg', 1000);
-- 10. Urgente bloqueante
select create_urgent_request('60000000-0000-0000-0000-000000000001', 2::smallint, 'Faltan terminales tubulares 6mm2',
  '20000000-0000-0000-0000-000000000001', 'P1', true, '30000000-0000-0000-0000-000000000001',
  '40000000-0000-0000-0000-000000000001', 100, 'und');
select pg_temp.check((select code like 'URG-____-0001' from urgent_requests), 'código URG generado');
select pg_temp.check((select status from tasks where id='40000000-0000-0000-0000-000000000001') = 'bloqueada', 'actividad bloqueada');
select pg_temp.expect_error($$select update_urgent_request((select id from urgent_requests), 'cerrado', 'x')$$, 'No autorizado');
reset role;

-- 11–12. Jefe recibe alerta y registra solución
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from notifications where link like '/urgentes/%') = 1, 'jefe notificado');
select update_urgent_request((select id from urgent_requests), 'recibido', 'Recibido, coordinando con almacén');
select update_urgent_request((select id from urgent_requests), 'asignado', null, null, null, 'Almacén');
select pg_temp.expect_error($$select update_urgent_request((select id from urgent_requests), 'solucionado', null)$$, 'solución');
select update_urgent_request((select id from urgent_requests), 'solucionado', 'Entregado', null, null, null, null, 'Almacén entregó 100 und');
reset role;
select pg_temp.check((select first_response_at is not null from urgent_requests), 'primera respuesta registrada');

-- 13–15. Técnico confirma, finaliza y envía reporte
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from notifications) >= 1, 'técnico notificado');
select update_urgent_request((select id from urgent_requests), 'confirmado', 'Recibido conforme');
select finish_task('40000000-0000-0000-0000-000000000001', 'Cableado terminado');
select pg_temp.check((select count(*) from time_entries where ended_at is null) = 0, 'sin tramos abiertos');
select submit_daily_report(lima_date(now()), 'Cableado de fuerza TG-01', 'Ninguno', null, null);
select pg_temp.expect_error($$select report_progress('40000000-0000-0000-0000-000000000001', 60)$$, 'no se puede modificar');
select pg_temp.expect_error($$update time_entries set notes='x'$$, 'permission denied');
reset role;

-- 20. Usuario sin permiso no ve información ajena
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.check((select count(*) from tasks) = 0, 'ajeno: 0 tareas');
select pg_temp.check((select count(*) from time_entries) = 0, 'ajeno: 0 horas');
select pg_temp.check((select count(*) from evidence_files) = 0, 'ajeno: 0 evidencias');
select pg_temp.check((select count(*) from urgent_requests) = 0, 'ajeno: 0 urgentes');
select pg_temp.check((select count(*) from daily_reports) = 0, 'ajeno: 0 reportes');
select pg_temp.check((select count(*) from audit_logs) = 0, 'ajeno: 0 auditoría');
select pg_temp.expect_error($$select review_daily_report((select id from daily_reports limit 1), 'validar', null)$$, 'no encontrado');
reset role;

-- Practicante no puede aprobar
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
select pg_temp.expect_error($$select decide_daily_report('00000000-0000-0000-0000-000000000000', 'aprobar', null)$$, 'Solo el Jefe');
reset role;

-- 16. Supervisor revisa
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select count(*) from daily_reports) = 1, 'supervisor ve reporte de su equipo');
select review_daily_report((select id from daily_reports), 'validar', 'Conforme');
reset role;

-- 17–18. Jefe aprueba; indicador oficial se actualiza
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select progress_approved from tasks) = 0, 'avance aprobado aún 0');
select decide_daily_report((select id from daily_reports), 'aprobar', null);
select pg_temp.check((select progress_approved from tasks) = 100, 'avance aprobado 100');
select pg_temp.expect_error($$select decide_daily_report((select id from daily_reports), 'aprobar', null)$$, 'no admite');
select pg_temp.check((select count(*) from approvals) = 3, 'historial de aprobaciones');
select pg_temp.check((select count(*) from audit_logs) > 0, 'auditoría registrada');
select pg_temp.expect_error($$delete from audit_logs$$, 'permission denied');
reset role;

-- Escalamiento sin duplicados
insert into auth.users(id, email) values ('00000000-0000-0000-0000-0000000000ff', 'x@demo.pe');
update urgent_requests set first_response_due = now() - interval '1 hour';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select create_urgent_request(null, 3::smallint, 'Prueba de vencimiento', null, 'P2', false);
reset role;
update urgent_requests set first_response_due = now() - interval '1 minute' where first_response_at is null;
select pg_temp.check(escalate_overdue_urgents() = 1, 'escalamiento generado');
select pg_temp.check(escalate_overdue_urgents() = 0, 'escalamiento no duplicado');

-- Fase 2: Kanban (set_task_status) y auditoría de exportaciones
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into tasks(id, project_id, panel_id, title, responsible_id)
values ('40000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001',
        '30000000-0000-0000-0000-000000000001','Peinado de cables TG-01','00000000-0000-0000-0000-00000000000c');
select pg_temp.expect_error($$select set_task_status('40000000-0000-0000-0000-000000000002','en_progreso')$$, 'Mi jornada');
select pg_temp.expect_error($$select set_task_status('40000000-0000-0000-0000-000000000002','bloqueada')$$, 'causa');
select set_task_status('40000000-0000-0000-0000-000000000002','bloqueada','Falta de planos');
select pg_temp.check((select count(*) from work_constraints where task_id='40000000-0000-0000-0000-000000000002' and resolved_at is null) = 1, 'bloqueo manual abre restricción');
select set_task_status('40000000-0000-0000-0000-000000000002','pendiente');
select pg_temp.check((select count(*) from work_constraints where task_id='40000000-0000-0000-0000-000000000002' and resolved_at is null) = 0, 'desbloqueo cierra restricción');
select log_export('horas','xlsx', 10, '{"desde":"2026-12-01"}');
select pg_temp.check((select count(*) from audit_logs where entity='exportacion') = 1, 'exportación auditada');
select pg_temp.expect_error($$select log_export('x','xlsx',1,null)$$, 'no válida');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.expect_error($$select set_task_status('40000000-0000-0000-0000-000000000002','cancelada')$$, 'No autorizado');
select create_urgent_request(null, 2::smallint, 'Faltan canaletas para peinado', '20000000-0000-0000-0000-000000000001',
  'P2', true, '30000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.expect_error($$select set_task_status('40000000-0000-0000-0000-000000000002','pendiente')$$, 'se libera al solucionarlo');
reset role;

-- Gerencia (solo lectura) y correo corporativo verificado para Jefe/Gerencia
insert into auth.users(id, email, email_confirmed_at) values
 ('00000000-0000-0000-0000-000000000011','gerente@americorpservicios.com', now()),
 ('00000000-0000-0000-0000-000000000012','falso@americorpservicios.com', null),
 ('00000000-0000-0000-0000-000000000013','gerente.gmail@gmail.com', now());
select pg_temp.check((select is_technical_admin from profiles where email = 'jefe@demo.pe'), 'primer administrador marcado como técnico');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.expect_error($$update profiles set role='gerencia', status='activo' where email='falso@americorpservicios.com'$$, 'verificado');
select pg_temp.expect_error($$update profiles set role='gerencia', status='activo' where email='gerente.gmail@gmail.com'$$, 'verificado');
select pg_temp.expect_error($$update profiles set role='jefe', status='activo' where email='gerente.gmail@gmail.com'$$, 'verificado');
update profiles set role='gerencia', status='activo' where email='gerente@americorpservicios.com';
update profiles set role='tecnico', status='activo' where email='gerente.gmail@gmail.com';
select pg_temp.expect_error($$update profiles set is_technical_admin = true where email='gerente.gmail@gmail.com'$$, 'administrador técnico');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-000000000011');
select pg_temp.check((select count(*) from projects) = 2, 'gerencia ve todos los proyectos');
select pg_temp.check((select count(*) from tasks) = 2, 'gerencia ve todas las actividades');
select pg_temp.check((select count(*) from time_entries) > 0, 'gerencia ve horas');
select pg_temp.check((select count(*) from urgent_requests) > 0, 'gerencia ve urgentes');
select pg_temp.check((select count(*) from audit_logs) > 0, 'gerencia ve auditoría');
select pg_temp.check((select count(*) from notifications where user_id <> auth.uid()) = 0, 'gerencia no ve notificaciones ajenas');
update projects set name = 'x';
select pg_temp.check((select count(*) from projects where name = 'x') = 0, 'gerencia no modifica proyectos');
select pg_temp.expect_error($$insert into clients(name) values ('x')$$, 'solo lectura');
select pg_temp.expect_error($$select create_urgent_request(null, 3::smallint, 'Prueba gerencia', null, 'P3', false)$$, 'solo lectura');
select pg_temp.expect_error($$select decide_daily_report((select id from daily_reports limit 1), 'aprobar', null)$$, 'Solo el Jefe');
select log_export('urgentes','csv', 1, null);
reset role;

\echo '== TODAS LAS PRUEBAS DE FLUJO PASARON =='
