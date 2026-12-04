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
