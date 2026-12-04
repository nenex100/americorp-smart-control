-- Simulación mínima de Supabase (auth/roles) para validar migraciones en PostgreSQL local.
-- NO ejecutar en Supabase.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}', email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
grant usage on schema auth to authenticated, anon;
grant usage on schema public to authenticated, anon;
-- Igual que los proyectos Supabase nuevos: SIN privilegios automáticos sobre tablas ni funciones del
-- esquema public. Las migraciones deben otorgar explícitamente lo necesario (ver …09_grants.sql).
alter default privileges in schema public revoke execute on functions from public;
