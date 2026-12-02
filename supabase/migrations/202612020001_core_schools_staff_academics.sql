-- ============================================================================
-- CLASSIO Migration 0001: Core Schools, Staff, Profiles & Academic History
-- ============================================================================
-- Hardened in Phase 1.1:
--   - Active school status enforced across all authorization helpers
--   - Admin MFA (aal2) enforced in is_school_admin()
--   - Composite FK (school_id, user_id, staff_role) -> user_profiles(school_id, id, role)
--   - ON DELETE RESTRICT on composite FKs to prevent school_id nullification
--   - current_user IN ('authenticated', 'anon') immutability guard (non-bypassable)
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Schools (Tenant Root)
-- ----------------------------------------------------------------------------
create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  status text not null default 'active' check (status in ('active', 'suspended', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. User Profiles (1:1 with auth.users; school-scoped role)
-- ----------------------------------------------------------------------------
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete restrict,
  role text not null check (role in ('school_admin', 'teacher', 'family')),
  full_name text not null,
  email text,
  phone text,
  status text not null default 'active' check (status in ('invited', 'active', 'disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, id, role)
);

create index if not exists idx_user_profiles_school_role
  on public.user_profiles (school_id, role);

-- ----------------------------------------------------------------------------
-- 3. School Staff (Administrators & Teachers)
-- ----------------------------------------------------------------------------
create table if not exists public.school_staff (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  user_id uuid unique,
  staff_role text not null check (staff_role in ('school_admin', 'teacher')),
  full_name text not null,
  email text not null,
  title text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, email),
  unique (school_id, user_id),
  foreign key (school_id, user_id, staff_role)
    references public.user_profiles(school_id, id, role) on delete restrict
);

create index if not exists idx_school_staff_school_role
  on public.school_staff (school_id, staff_role) where is_active = true;

-- ----------------------------------------------------------------------------
-- 4. Academic Years
-- ----------------------------------------------------------------------------
create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  name text not null,
  start_date date not null,
  end_date date not null,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  check (end_date > start_date),
  unique (school_id, id),
  unique (school_id, name)
);

create unique index if not exists idx_academic_years_one_current_per_school
  on public.academic_years (school_id)
  where is_current = true;

-- ----------------------------------------------------------------------------
-- 5. Classes (Academic-Year-Specific)
-- ----------------------------------------------------------------------------
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  grade_code text not null,
  name text not null,
  subject_focus text not null default '',
  created_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, academic_year_id, id),
  unique (school_id, academic_year_id, grade_code),
  foreign key (school_id, academic_year_id)
    references public.academic_years(school_id, id) on delete restrict
);

-- ----------------------------------------------------------------------------
-- 6. Teacher Class Assignments
-- ----------------------------------------------------------------------------
create table if not exists public.teacher_class_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  class_id uuid not null,
  staff_id uuid not null,
  is_primary boolean not null default false,
  assigned_at timestamptz not null default now(),
  unique (school_id, class_id, staff_id),
  foreign key (school_id, academic_year_id, class_id)
    references public.classes(school_id, academic_year_id, id) on delete cascade,
  foreign key (school_id, staff_id)
    references public.school_staff(school_id, id) on delete cascade
);

create index if not exists idx_teacher_class_assignments_staff
  on public.teacher_class_assignments (school_id, staff_id, class_id);

-- Ensure only active teachers can be assigned to classes
create or replace function public.enforce_active_teacher_assignment()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1
    from public.school_staff ss
    where ss.school_id = new.school_id
      and ss.id = new.staff_id
      and ss.staff_role = 'teacher'
      and ss.is_active = true
  ) then
    raise exception 'Teacher class assignment requires an active teacher in the same school'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger trg_teacher_class_assignments_active_teacher
  before insert or update on public.teacher_class_assignments
  for each row
  execute function public.enforce_active_teacher_assignment();

-- ----------------------------------------------------------------------------
-- 7. Students (Permanent Identity; NO family_id, NO auth_user_id)
-- ----------------------------------------------------------------------------
create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  admission_code text not null,
  full_name text not null,
  date_of_birth date,
  status text not null default 'active'
    check (status in ('active', 'inactive', 'graduated', 'transferred')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, admission_code)
);

-- ----------------------------------------------------------------------------
-- 8. Student Enrollments (Historical & Current Class Placement)
-- ----------------------------------------------------------------------------
create table if not exists public.student_enrollments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  student_id uuid not null,
  academic_year_id uuid not null,
  class_id uuid not null,
  roll_number text not null,
  status text not null default 'active'
    check (status in ('active', 'promoted', 'completed', 'withdrawn')),
  enrolled_at date not null default current_date,
  ended_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ended_at is null or ended_at >= enrolled_at),
  unique (school_id, id),
  unique (school_id, academic_year_id, class_id, roll_number),
  foreign key (school_id, student_id)
    references public.students(school_id, id) on delete restrict,
  foreign key (school_id, academic_year_id, class_id)
    references public.classes(school_id, academic_year_id, id) on delete restrict
);

create unique index if not exists idx_student_enrollments_one_active_per_year
  on public.student_enrollments (school_id, student_id, academic_year_id)
  where status = 'active';

create index if not exists idx_student_enrollments_class
  on public.student_enrollments (school_id, class_id, status);

-- ----------------------------------------------------------------------------
-- 9. Immutability Triggers (SECURITY INVOKER so current_user reflects caller)
-- ----------------------------------------------------------------------------
create or replace function public.prevent_sensitive_profile_mutation()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  -- Only privileged SECURITY DEFINER / migration roles may alter identity/role/status
  if current_user in ('authenticated', 'anon') then
    if new.id is distinct from old.id
       or new.school_id is distinct from old.school_id
       or new.role is distinct from old.role
       or new.status is distinct from old.status then
      raise exception 'Cannot modify immutable identity, school_id, role, or status fields directly'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

create trigger trg_user_profiles_immutable
  before update on public.user_profiles
  for each row
  execute function public.prevent_sensitive_profile_mutation();

-- ----------------------------------------------------------------------------
-- 10. Hardened Helper Functions (School Status + Admin MFA aal2 Enforced)
-- ----------------------------------------------------------------------------
create or replace function public.has_admin_mfa()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false);
$$;

create or replace function public.current_user_school_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select up.school_id
  from public.user_profiles up
  join public.schools s on s.id = up.school_id
  where up.id = auth.uid()
    and up.status = 'active'
    and s.status = 'active'
  limit 1;
$$;

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select up.role
  from public.user_profiles up
  join public.schools s on s.id = up.school_id
  where up.id = auth.uid()
    and up.status = 'active'
    and s.status = 'active'
  limit 1;
$$;

create or replace function public.is_school_admin(p_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.has_admin_mfa()
    and exists (
      select 1
      from public.schools s
      join public.user_profiles up
        on up.school_id = s.id
      join public.school_staff ss
        on ss.school_id = up.school_id
       and ss.user_id = up.id
       and ss.staff_role = up.role
      where s.id = p_school_id
        and s.status = 'active'
        and up.id = auth.uid()
        and up.role = 'school_admin'
        and up.status = 'active'
        and ss.staff_role = 'school_admin'
        and ss.is_active = true
    );
$$;

create or replace function public.is_assigned_teacher(p_school_id uuid, p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.schools s
    join public.user_profiles up
      on up.school_id = s.id
    join public.school_staff ss
      on ss.school_id = up.school_id
     and ss.user_id = up.id
     and ss.staff_role = up.role
    join public.teacher_class_assignments tca
      on tca.school_id = ss.school_id
     and tca.staff_id = ss.id
    where s.id = p_school_id
      and s.status = 'active'
      and up.id = auth.uid()
      and up.role = 'teacher'
      and up.status = 'active'
      and ss.staff_role = 'teacher'
      and ss.is_active = true
      and tca.class_id = p_class_id
  );
$$;

create or replace function public.is_teacher_for_student(p_school_id uuid, p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.student_enrollments se
    where se.school_id = p_school_id
      and se.student_id = p_student_id
      and se.status = 'active'
      and public.is_assigned_teacher(se.school_id, se.class_id)
  );
$$;

revoke all on function public.enforce_active_teacher_assignment() from public, anon, authenticated;
revoke all on function public.prevent_sensitive_profile_mutation() from public, anon, authenticated;
revoke all on function public.has_admin_mfa() from public, anon;
revoke all on function public.current_user_school_id() from public, anon;
revoke all on function public.current_user_role() from public, anon;
revoke all on function public.is_school_admin(uuid) from public, anon;
revoke all on function public.is_assigned_teacher(uuid, uuid) from public, anon;
revoke all on function public.is_teacher_for_student(uuid, uuid) from public, anon;

grant execute on function public.has_admin_mfa() to authenticated;
grant execute on function public.current_user_school_id() to authenticated;
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.is_school_admin(uuid) to authenticated;
grant execute on function public.is_assigned_teacher(uuid, uuid) to authenticated;
grant execute on function public.is_teacher_for_student(uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 11. Privileges & Restrictive Row-Level Security
-- ----------------------------------------------------------------------------
revoke all on public.schools from anon, authenticated;
revoke all on public.user_profiles from anon, authenticated;
revoke all on public.school_staff from anon, authenticated;
revoke all on public.academic_years from anon, authenticated;
revoke all on public.classes from anon, authenticated;
revoke all on public.teacher_class_assignments from anon, authenticated;
revoke all on public.students from anon, authenticated;
revoke all on public.student_enrollments from anon, authenticated;

grant select on public.schools to authenticated;
grant select, update (full_name, phone) on public.user_profiles to authenticated;
grant select, insert, update on public.school_staff to authenticated;
grant select, insert, update on public.academic_years to authenticated;
grant select, insert, update on public.classes to authenticated;
grant select, insert, delete on public.teacher_class_assignments to authenticated;
grant select, insert, update on public.students to authenticated;
grant select, insert, update on public.student_enrollments to authenticated;

alter table public.schools enable row level security;
alter table public.user_profiles enable row level security;
alter table public.school_staff enable row level security;
alter table public.academic_years enable row level security;
alter table public.classes enable row level security;
alter table public.teacher_class_assignments enable row level security;
alter table public.students enable row level security;
alter table public.student_enrollments enable row level security;

create policy "Members read own active school" on public.schools
  for select to authenticated
  using (id = public.current_user_school_id());

create policy "User reads own profile" on public.user_profiles
  for select to authenticated
  using (id = auth.uid());

create policy "School admin reads school profiles" on public.user_profiles
  for select to authenticated
  using (public.is_school_admin(school_id));

create policy "User updates own display name" on public.user_profiles
  for update to authenticated
  using (id = auth.uid() and status = 'active')
  with check (id = auth.uid() and status = 'active');

create policy "School admin manages staff" on public.school_staff
  for all to authenticated
  using (public.is_school_admin(school_id))
  with check (public.is_school_admin(school_id));

create policy "Staff reads own staff record" on public.school_staff
  for select to authenticated
  using (school_id = public.current_user_school_id() and user_id = auth.uid());

create policy "School members read academic years" on public.academic_years
  for select to authenticated
  using (school_id = public.current_user_school_id());

create policy "School admin manages academic years" on public.academic_years
  for all to authenticated
  using (public.is_school_admin(school_id))
  with check (public.is_school_admin(school_id));

create policy "School admin manages classes" on public.classes
  for all to authenticated
  using (public.is_school_admin(school_id))
  with check (public.is_school_admin(school_id));

create policy "Assigned teacher reads own classes" on public.classes
  for select to authenticated
  using (public.is_assigned_teacher(school_id, id));

create policy "School admin manages teacher assignments" on public.teacher_class_assignments
  for all to authenticated
  using (public.is_school_admin(school_id))
  with check (public.is_school_admin(school_id));

create policy "Teacher reads own class assignments" on public.teacher_class_assignments
  for select to authenticated
  using (
    school_id = public.current_user_school_id()
    and exists (
      select 1 from public.school_staff ss
      where ss.school_id = teacher_class_assignments.school_id
        and ss.id = teacher_class_assignments.staff_id
        and ss.user_id = auth.uid()
        and ss.is_active = true
    )
  );

create policy "School admin manages students" on public.students
  for all to authenticated
  using (public.is_school_admin(school_id))
  with check (public.is_school_admin(school_id));

create policy "Teacher reads assigned class students" on public.students
  for select to authenticated
  using (public.is_teacher_for_student(school_id, id));

create policy "School admin manages enrollments" on public.student_enrollments
  for all to authenticated
  using (public.is_school_admin(school_id))
  with check (public.is_school_admin(school_id));

create policy "Teacher reads assigned class enrollments" on public.student_enrollments
  for select to authenticated
  using (public.is_assigned_teacher(school_id, class_id));
