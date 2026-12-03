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
