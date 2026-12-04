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
