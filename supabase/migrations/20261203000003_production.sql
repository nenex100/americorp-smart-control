-- Fase 1: Mi jornada, horas-hombre, avances, reportes diarios, aprobaciones y evidencias

create type hour_type as enum ('productiva','apoyo','espera','retrabajo','administrativa',
                               'capacitacion','mantenimiento','orden_limpieza');
create type entry_source as enum ('tiempo_real','manual');
create type approval_status as enum ('borrador','enviado','en_revision','observado',
                                     'aprobado','rechazado','corregido');

-- Fecha operativa (America/Lima) de una marca temporal
create or replace function lima_date(ts timestamptz) returns date
language sql immutable as $$ select (ts at time zone 'America/Lima')::date $$;

-- ---------------------------------------------------------------------------
-- Reporte diario (uno por usuario y día)
-- ---------------------------------------------------------------------------
create table daily_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id),
  report_date date not null,
  status approval_status not null default 'borrador',
  summary text,
  pending_items text,
  missing_materials text,
  observations text,
  submitted_at timestamptz,
  supervisor_id uuid references profiles(id),
  supervisor_reviewed_at timestamptz,
  approver_id uuid references profiles(id),
  decided_at timestamptz,
  last_comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, report_date)
);
create index daily_reports_status_idx on daily_reports(status);

create or replace function ensure_daily_report(p_user uuid, p_date date) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  insert into daily_reports(user_id, report_date) values (p_user, p_date)
  on conflict (user_id, report_date) do nothing;
  select id into v_id from daily_reports where user_id = p_user and report_date = p_date;
  return v_id;
end $$;
revoke all on function ensure_daily_report(uuid, date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Horas-hombre. Fuente única: cada tramo de trabajo (iniciar→pausar) es un registro.
-- El cronómetro se calcula con started_at persistido; ended_at null = en curso.
-- ---------------------------------------------------------------------------
create table time_entries (
  id uuid primary key default gen_random_uuid(),
  client_id uuid unique,                         -- idempotencia (reintentos/offline)
  user_id uuid not null references profiles(id),
  task_id uuid references tasks(id),
  project_id uuid references projects(id),
  hour_type hour_type not null default 'productiva',
  source entry_source not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  is_overtime boolean not null default false,    -- clasificación adicional, no duplica horas
  notes text,
  daily_report_id uuid not null references daily_reports(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ended_at is null or ended_at > started_at),
  check (ended_at is null or ended_at - started_at <= interval '16 hours'),
  -- Sin superposición de tiempos para un mismo trabajador
  constraint time_entries_no_overlap exclude using gist (
    user_id with =,
    tstzrange(started_at, coalesce(ended_at, 'infinity'::timestamptz), '[)') with &&)
);
create unique index time_entries_one_open on time_entries(user_id) where ended_at is null;
create index time_entries_task_idx on time_entries(task_id);
create index time_entries_report_idx on time_entries(daily_report_id);

create table progress_records (
  id uuid primary key default gen_random_uuid(),
  client_id uuid unique,
  task_id uuid not null references tasks(id),
  user_id uuid not null references profiles(id),
  reported_progress numeric(5,2) not null check (reported_progress between 0 and 100),
  executed_quantity numeric(12,3),
  note text,
  daily_report_id uuid not null references daily_reports(id),
  created_at timestamptz not null default now()
);
create index progress_records_task_idx on progress_records(task_id);

-- Historial de aprobaciones (trazabilidad del flujo)
create table approvals (
  id bigint generated always as identity primary key,
  entity text not null,
  entity_id uuid not null,
  from_status approval_status,
  to_status approval_status not null,
  actor_id uuid not null references profiles(id),
  comment text,
  created_at timestamptz not null default now()
);
create index approvals_entity_idx on approvals(entity, entity_id);

-- Bloqueo: no se modifican registros de un reporte enviado/aprobado (sin modificaciones silenciosas)
create or replace function enforce_report_lock() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_status approval_status;
begin
  if current_setting('app.approval_flow', true) = 'on' then
    return coalesce(new, old);
  end if;
  select status into v_status from daily_reports
   where id = coalesce(new.daily_report_id, old.daily_report_id);
  if v_status not in ('borrador','observado') then
    -- Permitir cerrar un tramo en curso aunque el reporte ya se haya enviado no es válido:
    raise exception 'El reporte diario está %; no se puede modificar el registro', v_status;
  end if;
  if tg_op = 'UPDATE' then new.updated_at := now(); end if;
  return coalesce(new, old);
end $$;
create trigger time_entries_lock before insert or update or delete on time_entries
  for each row execute function enforce_report_lock();
create trigger progress_records_lock before insert or update or delete on progress_records
  for each row execute function enforce_report_lock();

create trigger time_entries_audit after insert or update or delete on time_entries
  for each row execute function audit_trigger();
create trigger progress_records_audit after insert or update or delete on progress_records
  for each row execute function audit_trigger();
create trigger daily_reports_audit after update on daily_reports
  for each row execute function audit_trigger();

-- ---------------------------------------------------------------------------
-- Evidencias fotográficas
-- ---------------------------------------------------------------------------
create table evidence_files (
  id uuid primary key default gen_random_uuid(),
  client_id uuid unique,
  uploaded_by uuid not null references profiles(id) default auth.uid(),
  project_id uuid references projects(id),
  panel_id uuid references panels(id),
  task_id uuid references tasks(id),
  urgent_request_id uuid,                        -- FK añadida en la migración de urgentes
  kind text not null default 'foto' check (kind in ('foto','audio','documento')),
  capture_mode text not null check (capture_mode in ('camara','importada')),
  original_path text not null,
  processed_path text,
  mime_type text not null,
  size_bytes bigint check (size_bytes > 0 and size_bytes <= 26214400),
  width int, height int,
  device_taken_at timestamptz,                   -- fecha reportada por el dispositivo
  received_at timestamptz not null default now(),-- fecha de recepción en servidor
  latitude numeric(9,6), longitude numeric(9,6), -- solo si el usuario lo autorizó
  caption text,
  metadata jsonb not null default '{}'::jsonb,
  check ((latitude is null) = (longitude is null))
);
create index evidence_project_idx on evidence_files(project_id, received_at desc);
create index evidence_task_idx on evidence_files(task_id);

-- ---------------------------------------------------------------------------
-- Funciones de supervisión
-- ---------------------------------------------------------------------------
create or replace function supervises_user(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select current_app_role() = 'supervisor' and exists (
    select 1 from project_members m join projects p on p.id = m.project_id
    where m.user_id = p_user
      and (p.supervisor_id = auth.uid()
           or exists (select 1 from project_members s where s.project_id = p.id and s.user_id = auth.uid())))
$$;

create or replace function setting_bool(p_key text, p_default boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::boolean from system_settings where key = p_key), p_default)
$$;

-- Cierre de tramo: máximo 16 h; tramos olvidados se cierran al límite y se marcan para revisión
create or replace function entry_close_time(p_started timestamptz) returns timestamptz
language sql stable as $$
  select least(greatest(now(), p_started + interval '1 second'), p_started + interval '16 hours')
$$;

-- ---------------------------------------------------------------------------
-- RPC: Mi jornada (modalidad A — tiempo real)
-- ---------------------------------------------------------------------------
create or replace function assert_active() returns app_role
language plpgsql stable security definer set search_path = public as $$
declare r app_role;
begin
  r := current_app_role();
  if r is null then raise exception 'Usuario no autorizado o no activo'; end if;
  return r;
end $$;

create or replace function start_task(p_task uuid, p_client_id uuid default null,
  p_hour_type hour_type default 'productiva') returns uuid
language plpgsql security definer set search_path = public as $$
declare v_now timestamptz := now(); v_task tasks; v_id uuid; v_open time_entries;
begin
  perform assert_active();
  if p_client_id is not null then
    select id into v_id from time_entries where client_id = p_client_id and user_id = auth.uid();
    if v_id is not null then return v_id; end if;   -- reintento idempotente
  end if;
  select * into v_task from tasks where id = p_task;
  if v_task.id is null or not is_task_assignee(p_task) then
    raise exception 'Actividad no asignada al usuario';
  end if;
  if v_task.status in ('completada','cancelada') then
    raise exception 'La actividad está %', v_task.status;
  end if;
  -- Cambiar de actividad: cerrar el tramo en curso
  select * into v_open from time_entries where user_id = auth.uid() and ended_at is null;
  if v_open.id is not null then
    if v_open.task_id = p_task then return v_open.id; end if;
    update time_entries set ended_at = entry_close_time(started_at) where id = v_open.id;
    update tasks set status = 'pausada' where id = v_open.task_id and status = 'en_progreso'
      and not exists (select 1 from time_entries e where e.task_id = v_open.task_id and e.ended_at is null);
  end if;
  insert into time_entries(client_id, user_id, task_id, project_id, hour_type, source, started_at, daily_report_id)
  values (p_client_id, auth.uid(), p_task, v_task.project_id, p_hour_type, 'tiempo_real', v_now,
          ensure_daily_report(auth.uid(), lima_date(v_now)))
  returning id into v_id;
  update tasks set status = 'en_progreso' where id = p_task and status in ('pendiente','pausada','bloqueada');
  return v_id;
end $$;

create or replace function pause_current_task(p_notes text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_open time_entries;
begin
  perform assert_active();
  select * into v_open from time_entries where user_id = auth.uid() and ended_at is null;
  if v_open.id is null then return null; end if;
  update time_entries set ended_at = entry_close_time(started_at),
         notes = coalesce(p_notes, notes) where id = v_open.id;
  update tasks set status = 'pausada' where id = v_open.task_id and status = 'en_progreso'
    and not exists (select 1 from time_entries e where e.task_id = v_open.task_id and e.ended_at is null);
  return v_open.id;
end $$;

create or replace function report_progress(p_task uuid, p_progress numeric,
  p_quantity numeric default null, p_note text default null, p_client_id uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform assert_active();
  if not is_task_assignee(p_task) then raise exception 'Actividad no asignada al usuario'; end if;
  if p_client_id is not null then
    select id into v_id from progress_records where client_id = p_client_id;
    if v_id is not null then return v_id; end if;
  end if;
  insert into progress_records(client_id, task_id, user_id, reported_progress, executed_quantity, note, daily_report_id)
  values (p_client_id, p_task, auth.uid(), p_progress, p_quantity, p_note,
          ensure_daily_report(auth.uid(), lima_date(now())))
  returning id into v_id;
  update tasks set progress_reported = greatest(progress_reported, p_progress) where id = p_task;
  return v_id;
end $$;

create or replace function finish_task(p_task uuid, p_note text default null,
  p_client_id uuid default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform assert_active();
  if not is_task_assignee(p_task) then raise exception 'Actividad no asignada al usuario'; end if;
  update time_entries set ended_at = entry_close_time(started_at)
   where user_id = auth.uid() and ended_at is null and task_id = p_task;
  perform report_progress(p_task, 100, null, coalesce(p_note, 'Actividad finalizada'), p_client_id);
  -- "completada" = terminada según el técnico; el avance oficial depende de la aprobación.
  update tasks set status = 'completada', completed_at = now() where id = p_task;
end $$;

-- ---------------------------------------------------------------------------
-- RPC: Mi jornada (modalidad B — registro al cierre del día)
-- ---------------------------------------------------------------------------
create or replace function add_manual_time_entry(p_task uuid, p_started timestamptz, p_ended timestamptz,
  p_hour_type hour_type, p_is_overtime boolean, p_notes text, p_client_id uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_project uuid;
begin
  perform assert_active();
  if p_client_id is not null then
    select id into v_id from time_entries where client_id = p_client_id and user_id = auth.uid();
    if v_id is not null then return v_id; end if;
  end if;
  if p_ended <= p_started then raise exception 'La hora de fin debe ser posterior al inicio'; end if;
  if p_ended > now() + interval '5 minutes' then raise exception 'No se pueden registrar horas futuras'; end if;
  if lima_date(p_started) <> lima_date(p_ended - interval '1 second') then
    raise exception 'Un registro manual no puede abarcar dos días';
  end if;
  if p_task is not null then
    if not is_task_assignee(p_task) then raise exception 'Actividad no asignada al usuario'; end if;
    select project_id into v_project from tasks where id = p_task;
  end if;
  begin
    insert into time_entries(client_id, user_id, task_id, project_id, hour_type, source, started_at, ended_at,
                             is_overtime, notes, daily_report_id)
    values (p_client_id, auth.uid(), p_task, v_project, p_hour_type, 'manual', p_started, p_ended,
            p_is_overtime, p_notes, ensure_daily_report(auth.uid(), lima_date(p_started)))
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'El periodo se superpone con otro registro de horas (posible duplicado del registro en tiempo real)';
  end;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- RPC: flujo de aprobación Técnico → Supervisor → Jefe
-- ---------------------------------------------------------------------------
create or replace function submit_daily_report(p_date date, p_summary text, p_pending text,
  p_missing text, p_observations text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_rep daily_reports; v_new approval_status;
begin
  perform assert_active();
  select * into v_rep from daily_reports where id = ensure_daily_report(auth.uid(), p_date);
  if v_rep.status not in ('borrador','observado') then
    raise exception 'El reporte ya fue enviado (estado: %)', v_rep.status;
  end if;
  if exists (select 1 from time_entries where daily_report_id = v_rep.id and ended_at is null) then
    raise exception 'Hay una actividad en curso. Páusela o finalícela antes de enviar el reporte';
  end if;
  if not exists (select 1 from time_entries where daily_report_id = v_rep.id) then
    raise exception 'El reporte no tiene horas registradas';
  end if;
  v_new := case when v_rep.status = 'observado' then 'corregido' else 'enviado' end;
  update daily_reports set status = v_new, summary = p_summary, pending_items = p_pending,
    missing_materials = p_missing, observations = p_observations, submitted_at = now()
   where id = v_rep.id;
  insert into approvals(entity, entity_id, from_status, to_status, actor_id)
  values ('daily_report', v_rep.id, v_rep.status, v_new, auth.uid());
  return v_rep.id;
end $$;

create or replace function review_daily_report(p_report uuid, p_decision text, p_comment text)
returns void
language plpgsql security definer set search_path = public as $$
declare v_rep daily_reports; v_new approval_status;
begin
  select * into v_rep from daily_reports where id = p_report for update;
  if v_rep.id is null then raise exception 'Reporte no encontrado'; end if;
  if not (is_jefe() or supervises_user(v_rep.user_id)) then raise exception 'No autorizado'; end if;
  if v_rep.user_id = auth.uid() then raise exception 'No puede revisar su propio reporte'; end if;
  if v_rep.status not in ('enviado','corregido') then
    raise exception 'El reporte está % y no admite revisión', v_rep.status;
  end if;
  if p_decision = 'validar' then v_new := 'en_revision';
  elsif p_decision = 'observar' then
    if coalesce(trim(p_comment), '') = '' then raise exception 'Debe indicar la observación'; end if;
    v_new := 'observado';
  else raise exception 'Decisión inválida'; end if;
  update daily_reports set status = v_new, supervisor_id = auth.uid(), supervisor_reviewed_at = now(),
    last_comment = p_comment where id = p_report;
  insert into approvals(entity, entity_id, from_status, to_status, actor_id, comment)
  values ('daily_report', p_report, v_rep.status, v_new, auth.uid(), p_comment);
end $$;

create or replace function decide_daily_report(p_report uuid, p_decision text, p_comment text)
returns void
language plpgsql security definer set search_path = public as $$
declare v_rep daily_reports; v_new approval_status; v_require boolean;
begin
  if not is_jefe() then raise exception 'Solo el Jefe de Taller emite la aprobación definitiva'; end if;
  select * into v_rep from daily_reports where id = p_report for update;
  if v_rep.id is null then raise exception 'Reporte no encontrado'; end if;
  if v_rep.user_id = auth.uid() then raise exception 'No puede aprobar su propio reporte'; end if;
  v_require := setting_bool('approval.require_supervisor_review', false);
  if v_rep.status = 'en_revision' or (not v_require and v_rep.status in ('enviado','corregido')) then
    null;
  else
    raise exception 'El reporte está % y no admite decisión%', v_rep.status,
      case when v_require then ' (requiere revisión previa del supervisor)' else '' end;
  end if;
  v_new := case p_decision when 'aprobar' then 'aprobado' when 'observar' then 'observado'
                           when 'rechazar' then 'rechazado' end;
  if v_new is null then raise exception 'Decisión inválida'; end if;
  if v_new in ('observado','rechazado') and coalesce(trim(p_comment), '') = '' then
    raise exception 'Debe indicar el motivo';
  end if;
  update daily_reports set status = v_new, approver_id = auth.uid(), decided_at = now(),
    last_comment = p_comment where id = p_report;
  insert into approvals(entity, entity_id, from_status, to_status, actor_id, comment)
  values ('daily_report', p_report, v_rep.status, v_new, auth.uid(), p_comment);
  if v_new = 'aprobado' then
    -- El avance aprobado oficial toma el mayor avance de registros aprobados (nunca retrocede silenciosamente)
    update tasks t set progress_approved = greatest(t.progress_approved, x.p)
      from (select pr.task_id, max(pr.reported_progress) p from progress_records pr
             where pr.daily_report_id = p_report group by pr.task_id) x
     where t.id = x.task_id;
  end if;
end $$;

create or replace function decide_daily_reports(p_reports uuid[], p_decision text, p_comment text)
returns int
language plpgsql security definer set search_path = public as $$
declare r uuid; n int := 0;
begin
  foreach r in array p_reports loop
    perform decide_daily_report(r, p_decision, p_comment);
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------------
-- Vista: horas por registro (en horas decimales). Respeta RLS del invocador.
-- ---------------------------------------------------------------------------
create view v_time_entries with (security_invoker = true) as
select e.*, round(extract(epoch from (coalesce(e.ended_at, now()) - e.started_at)) / 3600.0, 2) as hours,
       r.status as report_status, r.report_date
from time_entries e join daily_reports r on r.id = e.daily_report_id;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table daily_reports enable row level security;
alter table time_entries enable row level security;
alter table progress_records enable row level security;
alter table approvals enable row level security;
alter table evidence_files enable row level security;

create policy reports_read on daily_reports for select to authenticated
  using (user_id = auth.uid() or is_jefe() or supervises_user(user_id));
-- Solo campos de texto del borrador; los cambios de estado van por RPC
create policy reports_update_own on daily_reports for update to authenticated
  using (user_id = auth.uid() and status in ('borrador','observado'))
  with check (user_id = auth.uid() and status in ('borrador','observado'));

create policy time_read on time_entries for select to authenticated
  using (user_id = auth.uid() or is_jefe() or supervises_user(user_id));
create policy time_delete_own on time_entries for delete to authenticated
  using (user_id = auth.uid() and source = 'manual');

create policy progress_read on progress_records for select to authenticated
  using (user_id = auth.uid() or is_jefe() or supervises_user(user_id));

create policy approvals_read on approvals for select to authenticated using (
  actor_id = auth.uid() or is_jefe()
  or exists (select 1 from daily_reports r where r.id = entity_id
             and (r.user_id = auth.uid() or supervises_user(r.user_id))));

create policy evidence_read on evidence_files for select to authenticated using (
  uploaded_by = auth.uid() or is_jefe()
  or (project_id is not null and current_app_role() = 'supervisor' and can_access_project(project_id)));
create policy evidence_insert on evidence_files for insert to authenticated with check (
  uploaded_by = auth.uid() and is_active_user()
  and (task_id is null or is_task_assignee(task_id) or is_supervisor_or_jefe())
  and (project_id is null or can_access_project(project_id)));

-- Columnas que el usuario puede editar directamente en su borrador
revoke update on daily_reports from authenticated;
grant update (summary, pending_items, missing_materials, observations) on daily_reports to authenticated;
revoke insert, update on time_entries, progress_records, approvals from authenticated;
