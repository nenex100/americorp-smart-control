-- AMERICORP SMART CONTROL — instalación completa de la base de datos
-- Generado por scripts/build-setup-sql.sh. Ejecutar UNA sola vez en un proyecto Supabase NUEVO.
-- Para actualizaciones posteriores use solo las migraciones nuevas.
-- Cada migración va en su propia transacción (un valor nuevo de enum no puede usarse en la misma).

-- ===== 20261203000001_core.sql =====
begin;
-- AMERICORP SMART CONTROL — Fase 1: núcleo (usuarios, roles, auditoría, configuración)
-- Todas las marcas temporales se guardan en timestamptz (UTC) y se presentan en America/Lima.

create extension if not exists btree_gist;
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------
create type app_role as enum ('jefe', 'supervisor', 'tecnico', 'practicante');
create type user_status as enum ('pendiente', 'activo', 'suspendido', 'desactivado');

-- ---------------------------------------------------------------------------
-- Roles y permisos (matriz documentada en docs/PERMISSIONS.md)
-- ---------------------------------------------------------------------------
create table roles (
  code app_role primary key,
  name text not null,
  description text
);

create table permissions (
  code text primary key,
  description text not null
);

create table role_permissions (
  role app_role references roles(code) on delete cascade,
  permission text references permissions(code) on delete cascade,
  primary key (role, permission)
);

-- ---------------------------------------------------------------------------
-- Perfiles (1:1 con auth.users)
-- ---------------------------------------------------------------------------
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text,
  requested_position text,
  specialty text,
  phone text,
  avatar_path text,
  role app_role,                       -- null hasta que el Jefe lo asigne
  status user_status not null default 'pendiente',
  onboarding_completed boolean not null default false,
  approved_by uuid references profiles(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint active_requires_role check (status <> 'activo' or role is not null)
);
create index profiles_status_idx on profiles(status);

create table user_settings (
  user_id uuid primary key references profiles(id) on delete cascade,
  theme text not null default 'system' check (theme in ('light','dark','system')),
  email_notifications boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Crear perfil automáticamente al registrarse con Google
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ---------------------------------------------------------------------------
-- Funciones de autorización (usadas por RLS). SECURITY DEFINER para evitar recursión.
-- ---------------------------------------------------------------------------
create or replace function current_app_role() returns app_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and status = 'activo'
$$;

create or replace function is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and status = 'activo')
$$;

create or replace function is_jefe() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(current_app_role() = 'jefe', false)
$$;

create or replace function is_supervisor_or_jefe() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(current_app_role() in ('jefe','supervisor'), false)
$$;

create or replace function has_permission(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from role_permissions rp
    where rp.role = current_app_role() and rp.permission = p)
$$;

-- El usuario no puede auto-escalar privilegios: solo el Jefe cambia role/status.
create or replace function protect_profile_privileges() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role
      or new.status is distinct from old.status
      or new.approved_by is distinct from old.approved_by
      or new.approved_at is distinct from old.approved_at
      or new.email is distinct from old.email)
     and auth.uid() is not null          -- null = SQL Editor / service_role (sin usuario final)
     and not is_jefe() then
    raise exception 'No autorizado para modificar rol, estado o correo';
  end if;
  -- Un Jefe no puede quitarse a sí mismo el rol (evita quedarse sin administrador)
  if old.id = auth.uid() and old.role = 'jefe'
     and (new.role is distinct from 'jefe' or new.status <> 'activo') then
    raise exception 'El Jefe de Taller no puede revocar su propio acceso';
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_protect before update on profiles
  for each row execute function protect_profile_privileges();

-- Procedimiento seguro para el primer administrador.
-- Ejecutar SOLO desde el SQL Editor de Supabase (rol postgres/service_role).
create or replace function bootstrap_first_admin(p_email text) returns text
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if exists (select 1 from profiles where role = 'jefe' and status = 'activo') then
    raise exception 'Ya existe un Jefe de Taller activo. Use la pantalla de Usuarios.';
  end if;
  select id into v_id from profiles where lower(email) = lower(p_email);
  if v_id is null then
    raise exception 'No existe perfil para %. Inicie sesión con Google primero.', p_email;
  end if;
  update profiles set role = 'jefe', status = 'activo', onboarding_completed = true,
         approved_at = now() where id = v_id;
  return 'Jefe de Taller configurado: ' || p_email;
end $$;
revoke all on function bootstrap_first_admin(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Auditoría (append-only)
-- ---------------------------------------------------------------------------
create table audit_logs (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid,
  entity text not null,
  entity_id text,
  action text not null,           -- INSERT / UPDATE / DELETE / acción de negocio
  old_value jsonb,
  new_value jsonb,
  reason text
);
create index audit_logs_entity_idx on audit_logs(entity, entity_id);
create index audit_logs_time_idx on audit_logs(occurred_at desc);

create or replace function audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_id text;
begin
  v_id := coalesce(
    case when tg_op = 'DELETE' then to_jsonb(old)->>'id' else to_jsonb(new)->>'id' end, '');
  insert into audit_logs(actor_id, entity, entity_id, action, old_value, new_value)
  values (auth.uid(), tg_table_name, v_id, tg_op,
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

create or replace function log_action(p_entity text, p_entity_id text, p_action text,
  p_old jsonb, p_new jsonb, p_reason text) returns void
language sql security definer set search_path = public as $$
  insert into audit_logs(actor_id, entity, entity_id, action, old_value, new_value, reason)
  values (auth.uid(), p_entity, p_entity_id, p_action, p_old, p_new, p_reason)
$$;
revoke all on function log_action(text,text,text,jsonb,jsonb,text) from public, anon, authenticated;

create trigger profiles_audit after update on profiles
  for each row execute function audit_trigger();

-- ---------------------------------------------------------------------------
-- Configuración
-- ---------------------------------------------------------------------------
create table system_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_by uuid references profiles(id),
  updated_at timestamptz not null default now()
);

create table work_calendars (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  timezone text not null default 'America/Lima',
  start_time time not null default '08:30',
  end_time time not null default '18:00',
  break_minutes int not null default 60 check (break_minutes between 0 and 240),
  working_days int[] not null default '{1,2,3,4,5}',  -- ISO: 1=lunes … 7=domingo
  is_default boolean not null default false
);
create unique index work_calendars_one_default on work_calendars(is_default) where is_default;

create table holidays (
  day date primary key,
  description text not null
);

create trigger system_settings_audit after insert or update or delete on system_settings
  for each row execute function audit_trigger();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table roles enable row level security;
alter table permissions enable row level security;
alter table role_permissions enable row level security;
alter table profiles enable row level security;
alter table user_settings enable row level security;
alter table audit_logs enable row level security;
alter table system_settings enable row level security;
alter table work_calendars enable row level security;
alter table holidays enable row level security;

create policy roles_read on roles for select to authenticated using (true);
create policy permissions_read on permissions for select to authenticated using (true);
create policy role_permissions_read on role_permissions for select to authenticated using (true);

-- Perfil: cada uno ve el suyo; usuarios activos ven perfiles activos (nombres para asignaciones);
-- el Jefe ve y gestiona todos.
create policy profiles_self_read on profiles for select to authenticated
  using (id = auth.uid() or is_jefe() or (is_active_user() and status = 'activo'));
create policy profiles_self_update on profiles for update to authenticated
  using (id = auth.uid() or is_jefe()) with check (id = auth.uid() or is_jefe());

create policy user_settings_own on user_settings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Auditoría: solo lectura para el Jefe; nadie la modifica desde la app.
create policy audit_read on audit_logs for select to authenticated using (is_jefe());

create policy settings_read on system_settings for select to authenticated using (is_active_user());
create policy settings_write on system_settings for all to authenticated
  using (is_jefe()) with check (is_jefe());
create policy calendars_read on work_calendars for select to authenticated using (is_active_user());
create policy calendars_write on work_calendars for all to authenticated
  using (is_jefe()) with check (is_jefe());
create policy holidays_read on holidays for select to authenticated using (is_active_user());
create policy holidays_write on holidays for all to authenticated
  using (is_jefe()) with check (is_jefe());

revoke update, delete, truncate on audit_logs from authenticated, anon;

commit;

-- ===== 20261203000002_projects.sql =====
begin;
-- Fase 1: clientes, proyectos, tableros, etapas, actividades y asignaciones

create type project_status as enum (
  'pendiente','en_ingenieria','pendiente_materiales','en_fabricacion','en_inspeccion',
  'en_pruebas_fat','en_levantamiento_observaciones','listo_despacho','despachado',
  'finalizado','suspendido');
create type priority_level as enum ('baja','media','alta','critica');
create type task_status as enum ('pendiente','en_progreso','pausada','bloqueada','completada','cancelada');

create table clients (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  ruc text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table projects (
  id uuid primary key default gen_random_uuid(),
  sap_code text,
  internal_code text not null unique,
  name text not null,
  client_id uuid references clients(id),
  purchase_order text,
  description text,
  scope text,
  manager_id uuid references profiles(id),
  supervisor_id uuid references profiles(id),
  start_date date,
  contract_due_date date,
  projected_end_date date,
  budget_amount numeric(14,2) check (budget_amount >= 0),
  budget_currency char(3) not null default 'PEN' check (budget_currency in ('PEN','USD')),
  budgeted_hours numeric(10,2) check (budgeted_hours >= 0),
  planned_panel_count int check (planned_panel_count >= 0),
  priority priority_level not null default 'media',
  status project_status not null default 'pendiente',
  is_blocked boolean not null default false,       -- BLOQUEADO coexiste con cualquier etapa
  blocked_reason text,
  planned_progress numeric(5,2) not null default 0 check (planned_progress between 0 and 100),
  risks text,
  constraints_notes text,
  notes text,
  is_demo boolean not null default false,
  created_by uuid references profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projects_status_idx on projects(status);

create table project_members (
  project_id uuid references projects(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index project_members_user_idx on project_members(user_id);

create table panel_types (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);

create table panels (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete restrict,
  internal_code text not null unique,
  tag text not null,
  serial_number text,
  panel_type_id uuid references panel_types(id),
  description text,
  power_voltage text, control_voltage text, rated_current text, frequency text,
  power_rating text, operating_altitude text, dimensions text, enclosure_material text,
  ip_rating text, nema_rating text, ral_color text, enclosure_brand text,
  main_equipment text, manufacturer text,
  responsible_id uuid references profiles(id),
  fabrication_mode text check (fabrication_mode in ('interna','tercerizada','mixta')),
  planned_hours numeric(10,2) check (planned_hours >= 0),
  due_date date,
  status project_status not null default 'pendiente',
  is_blocked boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, tag)
);
create index panels_project_idx on panels(project_id);

create table production_stages (
  id smallint primary key,
  name text not null unique,
  sort_order smallint not null,
  is_active boolean not null default true
);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete restrict,
  panel_id uuid references panels(id) on delete restrict,
  stage_id smallint references production_stages(id),
  parent_id uuid references tasks(id) on delete restrict,
  title text not null,
  description text,
  responsible_id uuid references profiles(id),
  planned_start date,
  planned_end date check (planned_end is null or planned_start is null or planned_end >= planned_start),
  estimated_hours numeric(8,2) check (estimated_hours >= 0),
  planned_quantity numeric(12,3),
  unit text,
  complexity smallint check (complexity between 1 and 5),
  weight numeric(6,3) check (weight >= 0 and weight <= 100),   -- ponderación (%) dentro del tablero
  priority priority_level not null default 'media',
  status task_status not null default 'pendiente',
  progress_reported numeric(5,2) not null default 0 check (progress_reported between 0 and 100),
  progress_approved numeric(5,2) not null default 0 check (progress_approved between 0 and 100),
  requires_supervision boolean not null default false,
  created_by uuid references profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
create index tasks_project_idx on tasks(project_id);
create index tasks_panel_idx on tasks(panel_id);
create index tasks_responsible_idx on tasks(responsible_id);

create table task_assignments (
  task_id uuid references tasks(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  role text not null default 'apoyo' check (role in ('responsable','apoyo')),
  assigned_by uuid references profiles(id) default auth.uid(),
  assigned_at timestamptz not null default now(),
  primary key (task_id, user_id)
);
create index task_assignments_user_idx on task_assignments(user_id);

create table task_dependencies (
  task_id uuid references tasks(id) on delete cascade,
  depends_on uuid references tasks(id) on delete cascade,
  primary key (task_id, depends_on),
  check (task_id <> depends_on)
);

-- Mantener responsable dentro de task_assignments y como miembro del proyecto
create or replace function sync_task_responsible() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.responsible_id is not null then
    insert into task_assignments(task_id, user_id, role)
    values (new.id, new.responsible_id, 'responsable')
    on conflict (task_id, user_id) do update set role = 'responsable';
  end if;
  return new;
end $$;
create trigger tasks_sync_responsible after insert or update of responsible_id on tasks
  for each row execute function sync_task_responsible();

create or replace function sync_assignment_membership() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into project_members(project_id, user_id)
  select t.project_id, new.user_id from tasks t where t.id = new.task_id
  on conflict do nothing;
  return new;
end $$;
create trigger task_assignments_membership after insert on task_assignments
  for each row execute function sync_assignment_membership();

create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger projects_touch before update on projects for each row execute function touch_updated_at();
create trigger panels_touch before update on panels for each row execute function touch_updated_at();
create trigger tasks_touch before update on tasks for each row execute function touch_updated_at();

create trigger projects_audit after insert or update or delete on projects for each row execute function audit_trigger();
create trigger panels_audit after insert or update or delete on panels for each row execute function audit_trigger();
create trigger tasks_audit after insert or update or delete on tasks for each row execute function audit_trigger();
create trigger task_assignments_audit after insert or delete on task_assignments for each row execute function audit_trigger();

-- ---------------------------------------------------------------------------
-- Acceso por proyecto
-- ---------------------------------------------------------------------------
create or replace function can_access_project(p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_jefe() or (is_active_user() and exists (
    select 1 from projects p
    where p.id = p_project
      and (p.supervisor_id = auth.uid() or p.manager_id = auth.uid()
           or exists (select 1 from project_members m where m.project_id = p.id and m.user_id = auth.uid()))))
$$;

create or replace function can_manage_project(p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_jefe() or (current_app_role() = 'supervisor' and exists (
    select 1 from projects p where p.id = p_project
      and (p.supervisor_id = auth.uid()
           or exists (select 1 from project_members m where m.project_id = p.id and m.user_id = auth.uid()))))
$$;

create or replace function is_task_assignee(p_task uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from task_assignments a where a.task_id = p_task and a.user_id = auth.uid())
$$;

alter table clients enable row level security;
alter table projects enable row level security;
alter table project_members enable row level security;
alter table panel_types enable row level security;
alter table panels enable row level security;
alter table production_stages enable row level security;
alter table tasks enable row level security;
alter table task_assignments enable row level security;
alter table task_dependencies enable row level security;

create policy clients_read on clients for select to authenticated using (is_active_user());
create policy clients_write on clients for all to authenticated using (is_jefe()) with check (is_jefe());

create policy projects_read on projects for select to authenticated using (can_access_project(id));
create policy projects_insert on projects for insert to authenticated with check (is_jefe());
create policy projects_update on projects for update to authenticated using (is_jefe()) with check (is_jefe());

create policy members_read on project_members for select to authenticated using (can_access_project(project_id));
create policy members_write on project_members for all to authenticated
  using (can_manage_project(project_id)) with check (can_manage_project(project_id));

create policy panel_types_read on panel_types for select to authenticated using (is_active_user());
create policy panel_types_write on panel_types for all to authenticated using (is_jefe()) with check (is_jefe());

create policy panels_read on panels for select to authenticated using (can_access_project(project_id));
create policy panels_insert on panels for insert to authenticated with check (is_jefe());
create policy panels_update on panels for update to authenticated using (is_jefe()) with check (is_jefe());

create policy stages_read on production_stages for select to authenticated using (is_active_user());
create policy stages_write on production_stages for all to authenticated using (is_jefe()) with check (is_jefe());

-- Técnicos/practicantes ven solo actividades asignadas; supervisores las de sus proyectos.
create policy tasks_read on tasks for select to authenticated using (
  is_jefe()
  or (current_app_role() = 'supervisor' and can_access_project(project_id))
  or (is_active_user() and is_task_assignee(id)));
create policy tasks_insert on tasks for insert to authenticated with check (can_manage_project(project_id));
create policy tasks_update on tasks for update to authenticated
  using (can_manage_project(project_id)) with check (can_manage_project(project_id));

create policy assignments_read on task_assignments for select to authenticated using (
  user_id = auth.uid() or exists (select 1 from tasks t where t.id = task_id and can_manage_project(t.project_id)));
create policy assignments_write on task_assignments for all to authenticated
  using (exists (select 1 from tasks t where t.id = task_id and can_manage_project(t.project_id)))
  with check (exists (select 1 from tasks t where t.id = task_id and can_manage_project(t.project_id)));

create policy deps_read on task_dependencies for select to authenticated
  using (exists (select 1 from tasks t where t.id = task_id and can_access_project(t.project_id)));
create policy deps_write on task_dependencies for all to authenticated
  using (exists (select 1 from tasks t where t.id = task_id and can_manage_project(t.project_id)))
  with check (exists (select 1 from tasks t where t.id = task_id and can_manage_project(t.project_id)));

commit;

-- ===== 20261203000003_production.sql =====
begin;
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

commit;

-- ===== 20261203000004_urgents_notifications.sql =====
begin;
-- Fase 1: Centro de urgentes, SLA, escalamiento y notificaciones internas

create type urgent_priority as enum ('P1','P2','P3','P4');
create type urgent_status as enum ('registrado','recibido','en_evaluacion','asignado','en_gestion',
  'pendiente_compra','pendiente_entrega','solucionado','confirmado','cerrado','rechazado','reabierto');

create table request_categories (
  id smallint generated by default as identity primary key,
  name text not null unique,
  is_safety boolean not null default false,       -- muestra instrucciones de condición insegura
  is_active boolean not null default true,
  sort_order smallint not null default 100
);

-- Tiempos objetivo configurables (minutos)
create table sla_policies (
  priority urgent_priority primary key,
  label text not null,
  description text not null,
  first_response_minutes int not null check (first_response_minutes > 0),
  resolution_minutes int check (resolution_minutes > 0),
  business_hours_only boolean not null default false
);

-- Numeración correlativa anual: URG-2026-0001
create table urgent_counters (year int primary key, last_value int not null);

create table urgent_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid unique,
  code text not null unique,
  category_id smallint not null references request_categories(id),
  description text not null check (length(trim(description)) >= 5),
  project_id uuid references projects(id),          -- null = taller general
  panel_id uuid references panels(id),
  task_id uuid references tasks(id),
  priority urgent_priority not null,
  original_priority urgent_priority not null,
  blocks_production boolean not null,
  quantity numeric(12,3), unit text, brand text, model text, part_number text,
  required_by date,
  impact text,
  suggested_solution text,
  status urgent_status not null default 'registrado',
  requester_id uuid not null references profiles(id) default auth.uid(),
  assigned_user_id uuid references profiles(id),
  assigned_area text,                                -- compras, logística, almacén, ingeniería, proveedor…
  committed_date timestamptz,
  first_response_due timestamptz not null,
  resolution_due timestamptz,
  first_response_at timestamptz,
  solved_at timestamptz,
  confirmed_at timestamptz,
  closed_at timestamptz,
  solution text,
  purchase_request_ref text,
  purchase_order_ref text,
  merged_into uuid references urgent_requests(id),
  device_created_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index urgent_status_idx on urgent_requests(status);
create index urgent_requester_idx on urgent_requests(requester_id);
create index urgent_project_idx on urgent_requests(project_id);

alter table evidence_files add constraint evidence_urgent_fk
  foreign key (urgent_request_id) references urgent_requests(id);

create table request_status_history (
  id bigint generated always as identity primary key,
  request_id uuid not null references urgent_requests(id) on delete cascade,
  from_status urgent_status,
  to_status urgent_status not null,
  actor_id uuid references profiles(id),
  comment text,
  created_at timestamptz not null default now()
);
create index rsh_request_idx on request_status_history(request_id);

create table request_comments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references urgent_requests(id) on delete cascade,
  author_id uuid not null references profiles(id) default auth.uid(),
  body text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now()
);

create table request_escalations (
  id bigint generated always as identity primary key,
  request_id uuid not null references urgent_requests(id) on delete cascade,
  kind text not null check (kind in ('primera_respuesta','solucion')),
  escalated_at timestamptz not null default now(),
  notified_user_id uuid references profiles(id),
  unique (request_id, kind)                          -- evita escalamientos duplicados
);

-- Restricciones de producción vinculadas a urgentes (horas perdidas se calculan en Fase 2)
create table work_constraints (
  id uuid primary key default gen_random_uuid(),
  urgent_request_id uuid references urgent_requests(id),
  project_id uuid references projects(id),
  panel_id uuid references panels(id),
  task_id uuid references tasks(id),
  cause text not null,
  started_at timestamptz not null default now(),
  resolved_at timestamptz,
  created_by uuid references profiles(id) default auth.uid(),
  check (resolved_at is null or resolved_at >= started_at)
);
create unique index work_constraints_one_open_per_task on work_constraints(task_id)
  where resolved_at is null and task_id is not null;

-- ---------------------------------------------------------------------------
-- Notificaciones internas
-- ---------------------------------------------------------------------------
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  title text not null,
  body text,
  link text,
  priority text not null default 'normal' check (priority in ('baja','normal','alta','critica')),
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)                       -- no duplicar notificaciones
);
create index notifications_user_idx on notifications(user_id, read_at, created_at desc);

create or replace function notify_user(p_user uuid, p_title text, p_body text, p_link text,
  p_priority text, p_dedupe text) returns void
language sql security definer set search_path = public as $$
  insert into notifications(user_id, title, body, link, priority, dedupe_key)
  values (p_user, p_title, p_body, p_link, p_priority, p_dedupe)
  on conflict (user_id, dedupe_key) do nothing
$$;
revoke all on function notify_user(uuid,text,text,text,text,text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Creación de urgentes
-- ---------------------------------------------------------------------------
create or replace function next_urgent_code(p_at timestamptz) returns text
language plpgsql security definer set search_path = public as $$
declare v_year int := extract(year from p_at at time zone 'America/Lima'); v_n int;
begin
  insert into urgent_counters(year, last_value) values (v_year, 1)
  on conflict (year) do update set last_value = urgent_counters.last_value + 1
  returning last_value into v_n;
  return format('URG-%s-%s', v_year, lpad(v_n::text, 4, '0'));
end $$;

create or replace function create_urgent_request(
  p_client_id uuid, p_category smallint, p_description text, p_project uuid, p_priority urgent_priority,
  p_blocks boolean, p_panel uuid default null, p_task uuid default null, p_quantity numeric default null,
  p_unit text default null, p_brand text default null, p_model text default null, p_part text default null,
  p_required_by date default null, p_impact text default null, p_suggested text default null,
  p_device_created_at timestamptz default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_sla sla_policies; v_now timestamptz := now(); v_code text; v_jefe record;
        v_link text; v_sup uuid;
begin
  perform assert_active();
  if p_client_id is not null then
    select id into v_id from urgent_requests where client_id = p_client_id;
    if v_id is not null then return v_id; end if;
  end if;
  if p_project is not null and not can_access_project(p_project) then
    raise exception 'No tiene acceso al proyecto indicado';
  end if;
  select * into v_sla from sla_policies where priority = p_priority;
  v_code := next_urgent_code(v_now);
  insert into urgent_requests(client_id, code, category_id, description, project_id, panel_id, task_id,
    priority, original_priority, blocks_production, quantity, unit, brand, model, part_number,
    required_by, impact, suggested_solution, requester_id, first_response_due, resolution_due,
    device_created_at)
  values (p_client_id, v_code, p_category, trim(p_description), p_project, p_panel, p_task,
    p_priority, p_priority, p_blocks, p_quantity, p_unit, p_brand, p_model, p_part,
    p_required_by, p_impact, p_suggested, auth.uid(),
    v_now + make_interval(mins => v_sla.first_response_minutes),
    case when v_sla.resolution_minutes is not null then v_now + make_interval(mins => v_sla.resolution_minutes) end,
    p_device_created_at)
  returning id into v_id;

  insert into request_status_history(request_id, to_status, actor_id) values (v_id, 'registrado', auth.uid());

  if p_blocks and p_task is not null then
    insert into work_constraints(urgent_request_id, project_id, panel_id, task_id, cause)
    select v_id, p_project, p_panel, p_task, c.name from request_categories c where c.id = p_category
    on conflict do nothing;
    update tasks set status = 'bloqueada' where id = p_task and status in ('pendiente','en_progreso','pausada');
  end if;

  v_link := '/urgentes/' || v_id;
  for v_jefe in select id from profiles where role = 'jefe' and status = 'activo' loop
    perform notify_user(v_jefe.id, format('%s %s', p_priority, v_code), left(trim(p_description), 200),
      v_link, case when p_priority = 'P1' then 'critica' when p_priority = 'P2' then 'alta' else 'normal' end,
      'urgent:new:' || v_id);
  end loop;
  if p_project is not null then
    select supervisor_id into v_sup from projects where id = p_project;
    if v_sup is not null and v_sup <> auth.uid() then
      perform notify_user(v_sup, format('%s %s', p_priority, v_code), left(trim(p_description), 200),
        v_link, case when p_priority = 'P1' then 'critica' else 'alta' end, 'urgent:new:' || v_id);
    end if;
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Transiciones de estado (Jefe/Supervisor gestionan; el solicitante confirma o reabre)
-- ---------------------------------------------------------------------------
create or replace function can_manage_urgent(p_req urgent_requests) returns boolean
language sql stable security definer set search_path = public as $$
  select is_jefe() or (current_app_role() = 'supervisor'
     and (p_req.project_id is null or can_manage_project(p_req.project_id)))
$$;

create or replace function update_urgent_request(p_id uuid, p_status urgent_status, p_comment text,
  p_priority urgent_priority default null, p_assigned_user uuid default null, p_assigned_area text default null,
  p_committed timestamptz default null, p_solution text default null,
  p_pr_ref text default null, p_po_ref text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r urgent_requests; v_is_requester boolean; v_now timestamptz := now(); v_sla sla_policies;
begin
  perform assert_active();
  select * into r from urgent_requests where id = p_id for update;
  if r.id is null then raise exception 'Requerimiento no encontrado'; end if;
  v_is_requester := r.requester_id = auth.uid();

  if p_status in ('confirmado','reabierto') and v_is_requester and not can_manage_urgent(r) then
    if r.status <> 'solucionado' and not (p_status = 'reabierto' and r.status in ('cerrado')) then
      raise exception 'Solo puede confirmar o reabrir un requerimiento solucionado';
    end if;
  elsif not can_manage_urgent(r) then
    raise exception 'No autorizado para gestionar este requerimiento';
  end if;

  if r.status in ('cerrado','rechazado') and p_status <> 'reabierto' then
    raise exception 'El requerimiento está %; debe reabrirse primero', r.status;
  end if;
  if p_status = 'solucionado' and coalesce(trim(coalesce(p_solution, r.solution)), '') = '' then
    raise exception 'Debe registrar la solución';
  end if;
  if p_status in ('rechazado','reabierto') and coalesce(trim(p_comment), '') = '' then
    raise exception 'Debe indicar el motivo';
  end if;

  if p_priority is not null and p_priority <> r.priority then
    select * into v_sla from sla_policies where priority = p_priority;
    update urgent_requests set priority = p_priority,
      first_response_due = created_at + make_interval(mins => v_sla.first_response_minutes),
      resolution_due = case when v_sla.resolution_minutes is not null
                            then created_at + make_interval(mins => v_sla.resolution_minutes) end
     where id = p_id;
  end if;

  update urgent_requests set
    status = p_status,
    assigned_user_id = coalesce(p_assigned_user, assigned_user_id),
    assigned_area = coalesce(nullif(trim(p_assigned_area), ''), assigned_area),
    committed_date = coalesce(p_committed, committed_date),
    solution = coalesce(nullif(trim(p_solution), ''), solution),
    purchase_request_ref = coalesce(nullif(trim(p_pr_ref), ''), purchase_request_ref),
    purchase_order_ref = coalesce(nullif(trim(p_po_ref), ''), purchase_order_ref),
    -- Primera respuesta: primera acción de gestión distinta del solicitante
    first_response_at = case when first_response_at is null and not v_is_requester then v_now else first_response_at end,
    solved_at = case when p_status = 'solucionado' then v_now when p_status = 'reabierto' then null else solved_at end,
    confirmed_at = case when p_status = 'confirmado' then v_now when p_status = 'reabierto' then null else confirmed_at end,
    closed_at = case when p_status in ('cerrado','rechazado') then v_now when p_status = 'reabierto' then null else closed_at end,
    updated_at = v_now
  where id = p_id;

  insert into request_status_history(request_id, from_status, to_status, actor_id, comment)
  values (p_id, r.status, p_status, auth.uid(), nullif(trim(p_comment), ''));

  -- Liberar restricción de producción al solucionar
  if p_status in ('solucionado','confirmado','cerrado','rechazado') then
    update work_constraints set resolved_at = v_now where urgent_request_id = p_id and resolved_at is null;
    update tasks t set status = 'pausada' where t.id = r.task_id and t.status = 'bloqueada'
      and not exists (select 1 from work_constraints w where w.task_id = t.id and w.resolved_at is null);
  end if;

  if not v_is_requester then
    perform notify_user(r.requester_id, format('%s: %s', r.code, replace(p_status::text, '_', ' ')),
      coalesce(nullif(trim(p_comment), ''), nullif(trim(p_solution), ''), 'Estado actualizado'),
      '/urgentes/' || p_id,
      case when p_status = 'solucionado' then 'alta' else 'normal' end,
      format('urgent:%s:%s:%s', p_id, p_status, extract(epoch from v_now)::bigint));
  else
    perform notify_user(p.id, format('%s: %s por el solicitante', r.code, replace(p_status::text, '_', ' ')),
      nullif(trim(p_comment), ''), '/urgentes/' || p_id,
      case when p_status = 'reabierto' then 'alta' else 'normal' end,
      format('urgent:%s:%s:%s', p_id, p_status, extract(epoch from v_now)::bigint))
    from profiles p where p.role = 'jefe' and p.status = 'activo';
  end if;
end $$;

create or replace function add_urgent_comment(p_id uuid, p_body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare r urgent_requests; v_id uuid;
begin
  perform assert_active();
  select * into r from urgent_requests where id = p_id;
  if r.id is null or not (r.requester_id = auth.uid() or can_manage_urgent(r)) then
    raise exception 'No autorizado';
  end if;
  insert into request_comments(request_id, body) values (p_id, trim(p_body)) returning id into v_id;
  if r.requester_id <> auth.uid() then
    update urgent_requests set first_response_at = coalesce(first_response_at, now()) where id = p_id;
    perform notify_user(r.requester_id, r.code || ': nuevo comentario', left(trim(p_body), 200),
      '/urgentes/' || p_id, 'normal', 'urgent:comment:' || v_id);
  else
    perform notify_user(p.id, r.code || ': comentario del solicitante', left(trim(p_body), 200),
      '/urgentes/' || p_id, 'normal', 'urgent:comment:' || v_id)
    from profiles p where p.role = 'jefe' and p.status = 'activo';
  end if;
  return v_id;
end $$;

-- Escalamiento: ejecutar periódicamente (pg_cron cada 5 min o Edge Function programada)
create or replace function escalate_overdue_urgents() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; v_target uuid; v_inserted int;
begin
  v_target := nullif((select value #>> '{}' from system_settings where key = 'urgent.escalation_user_id'), '')::uuid;
  for r in
    select u.*, 'primera_respuesta' as kind from urgent_requests u
     where u.first_response_at is null and u.first_response_due < now()
       and u.status not in ('cerrado','rechazado','confirmado','solucionado')
    union all
    select u.*, 'solucion' from urgent_requests u
     where u.resolution_due is not null and u.resolution_due < now() and u.solved_at is null
       and u.status not in ('cerrado','rechazado','confirmado','solucionado')
  loop
    insert into request_escalations(request_id, kind, notified_user_id)
    values (r.id, r.kind, v_target) on conflict (request_id, kind) do nothing;
    get diagnostics v_inserted = row_count;
    if v_inserted > 0 then
      n := n + 1;
      perform notify_user(p.id, format('VENCIDO %s (%s)', r.code, replace(r.kind, '_', ' ')),
        left(r.description, 200), '/urgentes/' || r.id, 'critica', format('urgent:overdue:%s:%s', r.id, r.kind))
      from profiles p
      where p.status = 'activo' and (p.role = 'jefe' or p.id = v_target or p.id = r.assigned_user_id);
    end if;
  end loop;
  return n;
end $$;
revoke all on function escalate_overdue_urgents() from public, anon, authenticated;

create trigger urgent_audit after insert or update on urgent_requests for each row execute function audit_trigger();

-- Vista de duplicados potenciales (misma categoría y proyecto, abiertos, últimos 7 días)
create view v_urgent_possible_duplicates with (security_invoker = true) as
select a.id, b.id as similar_id, b.code as similar_code
from urgent_requests a join urgent_requests b
  on a.id <> b.id and a.category_id = b.category_id
 and a.project_id is not distinct from b.project_id
 and b.status not in ('cerrado','rechazado','confirmado')
 and b.created_at > a.created_at - interval '7 days' and b.merged_into is null;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table request_categories enable row level security;
alter table sla_policies enable row level security;
alter table urgent_counters enable row level security;
alter table urgent_requests enable row level security;
alter table request_status_history enable row level security;
alter table request_comments enable row level security;
alter table request_escalations enable row level security;
alter table work_constraints enable row level security;
alter table notifications enable row level security;

create policy categories_read on request_categories for select to authenticated using (is_active_user());
create policy categories_write on request_categories for all to authenticated using (is_jefe()) with check (is_jefe());
create policy sla_read on sla_policies for select to authenticated using (is_active_user());
create policy sla_write on sla_policies for all to authenticated using (is_jefe()) with check (is_jefe());

create policy urgent_read on urgent_requests for select to authenticated using (
  requester_id = auth.uid() or is_jefe()
  or (current_app_role() = 'supervisor' and (project_id is null or can_access_project(project_id))));

create policy rsh_read on request_status_history for select to authenticated
  using (exists (select 1 from urgent_requests u where u.id = request_id));   -- hereda RLS de urgent_requests
create policy comments_read on request_comments for select to authenticated
  using (exists (select 1 from urgent_requests u where u.id = request_id));
create policy escalations_read on request_escalations for select to authenticated using (is_supervisor_or_jefe());
create policy constraints_read on work_constraints for select to authenticated using (
  is_jefe() or (project_id is not null and can_access_project(project_id)) or created_by = auth.uid());

create policy notifications_own on notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_mark on notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on notifications from authenticated;
grant update (read_at) on notifications to authenticated;

revoke insert, update, delete on urgent_requests, request_status_history, request_comments,
  request_escalations, work_constraints from authenticated;

commit;

-- ===== 20261203000005_reference_data.sql =====
begin;
-- Datos de referencia (NO son datos de demostración). Configurables desde la app o SQL.

insert into roles(code, name, description) values
 ('jefe','Jefe de Taller','Administrador principal del taller'),
 ('supervisor','Supervisor','Gestiona proyectos y personal asignados'),
 ('tecnico','Técnico','Ejecuta y registra trabajos'),
 ('practicante','Practicante','Ejecuta trabajos asignados bajo supervisión');

insert into permissions(code, description) values
 ('users.manage','Aprobar usuarios, asignar roles y revocar accesos'),
 ('projects.create','Crear y editar proyectos y tableros'),
 ('projects.view_all','Ver todos los proyectos'),
 ('tasks.assign','Crear y asignar actividades en proyectos gestionados'),
 ('work.register','Registrar horas, avances y evidencias propias'),
 ('reports.review','Revisar/observar reportes diarios (nivel intermedio)'),
 ('reports.approve','Aprobación definitiva de reportes'),
 ('urgent.create','Reportar urgentes'),
 ('urgent.manage','Gestionar urgentes (asignar, solucionar, cerrar)'),
 ('dashboard.full','Dashboard ejecutivo completo'),
 ('dashboard.team','Dashboard operativo del equipo'),
 ('costs.view','Ver costos (Fase 3)'),
 ('audit.view','Consultar auditoría'),
 ('settings.manage','Configuración del sistema');

insert into role_permissions(role, permission)
select 'jefe', code from permissions;
insert into role_permissions(role, permission) values
 ('supervisor','tasks.assign'),('supervisor','work.register'),('supervisor','reports.review'),
 ('supervisor','urgent.create'),('supervisor','urgent.manage'),('supervisor','dashboard.team'),
 ('tecnico','work.register'),('tecnico','urgent.create'),
 ('practicante','work.register'),('practicante','urgent.create');

insert into production_stages(id, name, sort_order) values
 (1,'Revisión de ingeniería',1),(2,'Revisión de materiales',2),(3,'Recepción de gabinete',3),
 (4,'Inspección de gabinete',4),(5,'Recepción de equipos',5),(6,'Mecanizado',6),(7,'Montaje',7),
 (8,'Instalación de canaletas',8),(9,'Instalación de rieles DIN',9),(10,'Fabricación de barras',10),
 (11,'Cableado de fuerza',11),(12,'Cableado de control',12),(13,'Rotulado',13),
 (14,'Inspección visual',14),(15,'Verificación de torque',15),(16,'Pruebas de continuidad',16),
 (17,'Pruebas de aislamiento',17),(18,'Verificación de puesta a tierra',18),(19,'Energización',19),
 (20,'Configuración de equipos',20),(21,'Pruebas funcionales',21),(22,'Pruebas FAT',22),
 (23,'Levantamiento de observaciones',23),(24,'Limpieza y acabados',24),(25,'Documentación',25),
 (26,'Liberación',26),(27,'Embalaje',27),(28,'Despacho',28);

insert into request_categories(name, is_safety, sort_order) values
 ('Equipos eléctricos faltantes',false,1),('Consumibles',false,2),('Materiales',false,3),
 ('Herramientas',false,4),('Instrumentos de medición',false,5),('EPP',false,6),
 ('Planos eléctricos',false,7),('Planos mecánicos',false,8),('Errores de ingeniería',false,9),
 ('Información técnica faltante',false,10),('Apoyo de personal',false,11),('Soporte técnico',false,12),
 ('Infraestructura',false,13),('Falta de energía',false,14),('Fallas de equipos',false,15),
 ('Material defectuoso',false,16),('Problemas de calidad',false,17),('Problemas de seguridad',true,18),
 ('Logística',false,19),('Otros',false,99);

insert into sla_policies(priority, label, description, first_response_minutes, resolution_minutes) values
 ('P1','CRÍTICA','Producción paralizada, actividad crítica bloqueada o condición de seguridad',15,240),
 ('P2','ALTA','Afectará la producción durante la jornada',60,480),
 ('P3','MEDIA','Necesidad durante las próximas 24 horas',240,1440),
 ('P4','BAJA','Solicitud preventiva o reposición programable',1440,4320);

insert into panel_types(name) values
 ('Tablero de fuerza'),('Tablero de control'),('Tablero de fuerza y control'),
 ('Tablero de automatización'),('Centro de control de motores (CCM)'),('Tablero de distribución'),
 ('Tablero de variadores'),('Otro');

insert into work_calendars(name, is_default) values ('Taller Villa El Salvador', true);

insert into system_settings(key, value, description) values
 ('approval.require_supervisor_review','false','Si es true, el Jefe solo aprueba reportes validados por un supervisor'),
 ('urgent.escalation_user_id','""','Responsable alternativo para escalamientos (uuid de perfil)'),
 ('evidence.max_image_px','1920','Lado mayor de la imagen procesada (px)'),
 ('evidence.jpeg_quality','0.82','Calidad JPEG de la imagen procesada'),
 ('site.name','"Planta Villa El Salvador"','Sede mostrada en marca de agua');

-- Realtime para notificaciones y urgentes (si la publicación existe — Supabase)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table notifications, urgent_requests, time_entries;
  end if;
end $$;

commit;

-- ===== 20261203000006_storage.sql =====
begin;
-- Almacenamiento privado de evidencias. Ruta obligatoria: {user_id}/{yyyy}/{mm}/{uuid}-{original|processed}.jpg
-- Lectura mediante URLs firmadas generadas en el servidor tras validar acceso a la fila evidence_files.

do $$ begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('evidence', 'evidence', false, 26214400,
            array['image/jpeg','image/png','image/webp','audio/webm','audio/mp4','audio/mpeg','application/pdf'])
    on conflict (id) do nothing;

    execute $p$
      create policy evidence_upload_own on storage.objects for insert to authenticated
      with check (bucket_id = 'evidence' and public.is_active_user()
                  and (storage.foldername(name))[1] = auth.uid()::text)
    $p$;
    -- Lectura: dueño del archivo, o quien pueda leer la fila evidence_files asociada (RLS)
    execute $p$
      create policy evidence_read on storage.objects for select to authenticated
      using (bucket_id = 'evidence' and (
        (storage.foldername(name))[1] = auth.uid()::text
        or exists (select 1 from public.evidence_files e
                   where e.original_path = name or e.processed_path = name)))
    $p$;
    -- Sin políticas de UPDATE/DELETE: las evidencias no se sobrescriben ni eliminan desde la app.
  end if;
end $$;

commit;

-- ===== 20261203000007_task_notifications.sql =====
begin;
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

commit;

-- ===== 20261203000008_kanban_exports.sql =====
begin;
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

commit;

-- ===== 20261204000009_grants.sql =====
begin;
-- Permisos explícitos para el rol `authenticated`.
-- Los proyectos Supabase nuevos ya NO otorgan privilegios automáticos sobre las tablas del esquema
-- public: sin esto, un usuario con sesión recibe «permission denied» y no puede leer ni su perfil.
-- La seguridad real sigue en RLS (todas las tablas la tienen activa) y en las RPC.
-- Migración aditiva e idempotente: puede ejecutarse más de una vez.

grant usage on schema public to authenticated, anon;

-- 1. Tablas, vistas y secuencias: acceso base para usuarios con sesión (filtrado por RLS).
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- 2. Restricciones que ya definían las migraciones anteriores (se vuelven a aplicar tras el GRANT).
revoke update, delete, truncate on audit_logs from authenticated, anon;
revoke insert on audit_logs from authenticated;
revoke update on daily_reports from authenticated;
grant update (summary, pending_items, missing_materials, observations) on daily_reports to authenticated;
revoke insert, update on time_entries, progress_records, approvals from authenticated;
revoke update on notifications from authenticated;
grant update (read_at) on notifications to authenticated;
revoke insert, update, delete on urgent_requests, request_status_history, request_comments,
  request_escalations, work_constraints from authenticated;
revoke insert, update, delete on urgent_counters from authenticated;

-- 3. Funciones: ejecutables por usuarios con sesión, salvo las de administración.
grant execute on all functions in schema public to authenticated;
revoke all on function bootstrap_first_admin(text) from public, anon, authenticated;
revoke all on function log_action(text,text,text,jsonb,jsonb,text) from public, anon, authenticated;
revoke all on function ensure_daily_report(uuid, date) from public, anon, authenticated;
revoke all on function notify_user(uuid,text,text,text,text,text) from public, anon, authenticated;
revoke all on function escalate_overdue_urgents() from public, anon, authenticated;

-- 4. Objetos que creen migraciones futuras (como el propietario que las ejecuta).
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
alter default privileges in schema public grant execute on functions to authenticated;

commit;

-- ===== 20261204000010_rol_gerencia.sql =====
begin;
-- Nuevo rol Gerencia (consulta de toda la información, solo lectura).
-- Va en una migración propia: PostgreSQL no permite usar un valor nuevo de un enum en la misma
-- transacción en que se agrega. Ejecutar sola, antes de …11_gerencia_correo_corporativo.sql.
alter type app_role add value if not exists 'gerencia';

commit;

-- ===== 20261204000011_gerencia_correo_corporativo.sql =====
begin;
-- Gerencia (solo lectura) y correo corporativo verificado para Jefe de Taller y Gerencia.
-- Reglas:
--  * Los roles Jefe de Taller y Gerencia solo se asignan a cuentas cuyo correo pertenece al dominio
--    corporativo (system_settings 'security.corporate_domain') y está VERIFICADO (email_confirmed_at).
--  * Excepción: el administrador técnico creado con bootstrap_first_admin (is_technical_admin).
--  * Gerencia puede leer toda la información (salvo notificaciones y preferencias personales) y
--    exportar; cualquier escritura se rechaza en la base de datos.
-- Migración aditiva e idempotente.

alter table profiles add column if not exists is_technical_admin boolean not null default false;
comment on column profiles.is_technical_admin is 'Administrador técnico (bootstrap): exento de la regla de correo corporativo';

insert into roles(code, name, description)
values ('gerencia', 'Gerencia', 'Consulta toda la información del taller (solo lectura)')
on conflict (code) do nothing;

insert into system_settings(key, value, description)
values ('security.corporate_domain', '"americorpservicios.com"',
        'Dominio de correo obligatorio (y verificado) para los roles Jefe de Taller y Gerencia')
on conflict (key) do nothing;

-- Los Jefes activos existentes (creados con bootstrap) quedan como administradores técnicos.
update profiles set is_technical_admin = true
 where role = 'jefe' and status = 'activo' and not is_technical_admin;

-- ---------------------------------------------------------------------------
-- Funciones
-- ---------------------------------------------------------------------------
create or replace function is_gerencia() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(current_app_role()::text = 'gerencia', false)
$$;

create or replace function corporate_domain() returns text
language sql stable security definer set search_path = public as $$
  select lower(coalesce((select value #>> '{}' from system_settings where key = 'security.corporate_domain'), ''))
$$;

/** ¿El usuario tiene un correo del dominio corporativo y verificado por Supabase Auth? */
create or replace function corporate_email_verified(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from auth.users u
    where u.id = p_user and u.email_confirmed_at is not null
      and corporate_domain() <> ''
      and lower(split_part(u.email, '@', 2)) = corporate_domain())
$$;

-- ---------------------------------------------------------------------------
-- Protección de perfiles (reemplaza la versión de la migración 01: añade is_technical_admin)
-- ---------------------------------------------------------------------------
create or replace function protect_profile_privileges() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role
      or new.status is distinct from old.status
      or new.approved_by is distinct from old.approved_by
      or new.approved_at is distinct from old.approved_at
      or new.email is distinct from old.email)
     and auth.uid() is not null          -- null = SQL Editor / service_role (sin usuario final)
     and not is_jefe() then
    raise exception 'No autorizado para modificar rol, estado o correo';
  end if;
  -- La marca de administrador técnico solo se cambia desde el SQL Editor.
  if new.is_technical_admin is distinct from old.is_technical_admin and auth.uid() is not null then
    raise exception 'No autorizado para modificar el administrador técnico';
  end if;
  -- Un Jefe no puede quitarse a sí mismo el rol (evita quedarse sin administrador)
  if old.id = auth.uid() and old.role = 'jefe'
     and (new.role is distinct from 'jefe' or new.status <> 'activo') then
    raise exception 'El Jefe de Taller no puede revocar su propio acceso';
  end if;
  new.updated_at := now();
  return new;
end $$;

/** Jefe de Taller y Gerencia exigen correo corporativo verificado (salvo administrador técnico). */
create or replace function enforce_corporate_roles() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role::text in ('jefe', 'gerencia') and new.status = 'activo' and not new.is_technical_admin
     and (tg_op = 'INSERT' or new.role is distinct from old.role or new.status is distinct from old.status)
     and not corporate_email_verified(new.id) then
    raise exception 'Jefe de Taller y Gerencia requieren un correo @% verificado. Pida al usuario que se registre con su correo corporativo y confirme el mensaje de verificación.', corporate_domain();
  end if;
  return new;
end $$;
drop trigger if exists profiles_zz_corporate_roles on profiles;
create trigger profiles_zz_corporate_roles before insert or update on profiles
  for each row execute function enforce_corporate_roles();

-- El primer administrador queda marcado como administrador técnico.
create or replace function bootstrap_first_admin(p_email text) returns text
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if exists (select 1 from profiles where role = 'jefe' and status = 'activo') then
    raise exception 'Ya existe un Jefe de Taller activo. Use la pantalla de Usuarios.';
  end if;
  select id into v_id from profiles where lower(email) = lower(p_email);
  if v_id is null then
    raise exception 'No existe perfil para %. Inicie sesión primero.', p_email;
  end if;
  update profiles set role = 'jefe', status = 'activo', onboarding_completed = true,
         is_technical_admin = true, approved_at = now() where id = v_id;
  return 'Jefe de Taller (administrador técnico) configurado: ' || p_email;
end $$;
revoke all on function bootstrap_first_admin(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Gerencia: lectura de todo (políticas permisivas adicionales) y escritura bloqueada
-- ---------------------------------------------------------------------------
do $$ declare t text; begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
      and c.relname not in ('notifications', 'user_settings')
  loop
    execute format('drop policy if exists gerencia_read on %I', t);
    execute format('create policy gerencia_read on %I for select to authenticated using (is_gerencia())', t);
  end loop;
end $$;

create or replace function deny_gerencia_write() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_gerencia() then raise exception 'Gerencia tiene acceso de solo lectura'; end if;
  return coalesce(new, old);
end $$;

do $$ declare t text; begin
  foreach t in array array['clients','projects','project_members','panels','tasks','task_assignments',
    'task_dependencies','daily_reports','time_entries','progress_records','approvals','evidence_files',
    'urgent_requests','request_comments','work_constraints','system_settings','sla_policies',
    'request_categories','holidays','work_calendars']
  loop
    execute format('drop trigger if exists zz_deny_gerencia_write on %I', t);
    execute format('create trigger zz_deny_gerencia_write before insert or update or delete on %I
                    for each row execute function deny_gerencia_write()', t);
  end loop;
end $$;

grant execute on function is_gerencia(), corporate_domain(), corporate_email_verified(uuid) to authenticated;

-- Para la pantalla de Usuarios: qué cuentas tienen correo corporativo verificado (solo el Jefe).
create or replace function corporate_verification_status()
returns table(user_id uuid, corporate_verified boolean)
language sql stable security definer set search_path = public as $$
  select p.id, corporate_email_verified(p.id) from profiles p where is_jefe()
$$;
revoke all on function corporate_verification_status() from public, anon;
grant execute on function corporate_verification_status() to authenticated;

commit;
