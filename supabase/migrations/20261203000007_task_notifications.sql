-- Notificar al trabajador cuando se le asigna una actividad
create or replace function notify_task_assignment() returns trigger
language plpgsql security definer set search_path = public as $$
declare t tasks; v_tag text;
begin
  if new.user_id = auth.uid() then return new; end if;
  select * into t from tasks where id = new.task_id;
  select tag into v_tag from panels where id = t.panel_id;
  perform notify_user(new.user_id, 'Nueva actividad asignada',
    t.title || coalesce(' · ' || v_tag, ''), '/jornada',
    case when t.priority in ('alta','critica') then 'alta' else 'normal' end,
    'task:assigned:' || new.task_id || ':' || new.user_id);
  return new;
end $$;

create trigger task_assignments_notify after insert on task_assignments
  for each row execute function notify_task_assignment();

-- Notificar a revisores cuando un reporte diario es enviado
create or replace function notify_report_submitted() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if new.status in ('enviado','corregido') and old.status is distinct from new.status then
    select coalesce(full_name, email) into v_name from profiles where id = new.user_id;
    perform notify_user(p.id, 'Reporte diario por revisar',
      v_name || ' · ' || to_char(new.report_date, 'DD/MM/YYYY'), '/aprobaciones', 'normal',
      'report:' || new.id || ':' || new.status || ':' || extract(epoch from now())::bigint)
    from profiles p
    where p.status = 'activo' and p.id <> new.user_id and (
      p.role = 'jefe' or (p.role = 'supervisor' and exists (
        select 1 from project_members m join projects pr on pr.id = m.project_id
        where m.user_id = new.user_id
          and (pr.supervisor_id = p.id or exists (select 1 from project_members s where s.project_id = pr.id and s.user_id = p.id)))));
  elsif new.status in ('observado','aprobado','rechazado') and old.status is distinct from new.status then
    perform notify_user(new.user_id, 'Reporte ' || to_char(new.report_date, 'DD/MM/YYYY') || ': ' || new.status::text,
      new.last_comment, '/jornada?fecha=' || new.report_date, case when new.status = 'aprobado' then 'normal' else 'alta' end,
      'report:' || new.id || ':' || new.status || ':' || extract(epoch from now())::bigint);
  end if;
  return new;
end $$;

create trigger daily_reports_notify after update of status on daily_reports
  for each row execute function notify_report_submitted();
