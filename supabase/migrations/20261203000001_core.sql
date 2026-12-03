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
