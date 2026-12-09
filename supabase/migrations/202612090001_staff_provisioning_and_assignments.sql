-- ============================================================================
-- CLASSIO Migration 202612090001: Staff Provisioning, Deactivation & Class Assignments
-- ============================================================================
-- Reuses existing public.user_profiles, public.school_staff, and
-- public.teacher_class_assignments tables.
-- Enforces administrator MFA (aal2) and school scope server-side via
-- public.is_school_admin(p_school_id).
-- ============================================================================

begin;

create unique index if not exists idx_school_staff_school_lower_email
  on public.school_staff (school_id, lower(email));

create or replace function public.admin_provision_staff(
  p_school_id uuid,
  p_email text,
  p_full_name text,
  p_staff_role text,
  p_title text default '',
  p_user_id uuid default null
)
returns table (
  staff_id uuid,
  user_id uuid,
  staff_role text,
  full_name text,
  email text,
  title text,
  is_active boolean,
  linked boolean
)
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := btrim(coalesce(p_full_name, ''));
  v_title text := btrim(coalesce(p_title, ''));
  v_target_user_id uuid;
  v_existing public.school_staff%rowtype;
  v_profile public.user_profiles%rowtype;
  v_row public.school_staff%rowtype;
begin
  if not public.is_school_admin(p_school_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_staff_role is null or p_staff_role not in ('teacher', 'school_admin') then
    raise exception 'Invalid staff role' using errcode = '22023';
  end if;

  if length(v_name) not between 1 and 150
     or length(v_title) > 150
     or length(v_email) not between 5 and 254
     or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'Invalid staff details' using errcode = '22023';
  end if;

  if p_user_id is not null then
    select u.id
      into v_target_user_id
    from auth.users u
    where u.id = p_user_id
      and lower(coalesce(u.email, '')) = v_email;

    if not found then
      raise exception 'Auth account not found or email does not match' using errcode = '22023';
    end if;
  else
    select u.id
      into v_target_user_id
    from auth.users u
    where lower(coalesce(u.email, '')) = v_email
      and u.email_confirmed_at is not null
    order by u.email_confirmed_at desc nulls last, u.id
    limit 1;
  end if;

  if v_target_user_id is not null then
    if exists (select 1 from public.families f where f.auth_user_id = v_target_user_id) then
      raise exception 'Account is already bound to a family profile' using errcode = '23505';
    end if;

    select *
      into v_profile
    from public.user_profiles up
    where up.id = v_target_user_id
    for update;

    if found and (v_profile.school_id <> p_school_id or v_profile.role <> p_staff_role) then
      raise exception 'Account already belongs to another school or role' using errcode = '23505';
    end if;
  end if;

  select *
    into v_existing
  from public.school_staff ss
  where ss.school_id = p_school_id
    and lower(ss.email) = v_email
  for update;

  if found then
    if v_existing.staff_role <> p_staff_role then
      raise exception 'Staff email already exists with a different role' using errcode = '23505';
    end if;

    if v_target_user_id is not null then
      if v_existing.user_id is not null and v_existing.user_id <> v_target_user_id then
        raise exception 'Staff email is already linked to a different Auth account' using errcode = '23505';
      end if;

      if exists (
        select 1
        from public.school_staff ss
        where ss.user_id = v_target_user_id
          and ss.id <> v_existing.id
      ) then
        raise exception 'Auth account is already linked to another staff record' using errcode = '23505';
      end if;

      insert into public.user_profiles (id, school_id, role, full_name, email, status)
      values (v_target_user_id, p_school_id, p_staff_role, v_name, v_email, 'active')
      on conflict (id) do update
        set full_name = excluded.full_name,
            email = excluded.email,
            status = 'active',
            updated_at = now()
      where public.user_profiles.school_id = p_school_id
        and public.user_profiles.role = p_staff_role;

      update public.school_staff
         set user_id = v_target_user_id,
             full_name = v_name,
             email = v_email,
             title = v_title,
             updated_at = now()
       where id = v_existing.id
      returning * into v_row;
    else
      update public.school_staff
         set full_name = v_name,
             email = v_email,
             title = v_title,
             updated_at = now()
       where id = v_existing.id
      returning * into v_row;
    end if;
  else
    if v_target_user_id is not null then
      if exists (select 1 from public.school_staff ss where ss.user_id = v_target_user_id) then
        raise exception 'Auth account is already linked to another staff record' using errcode = '23505';
      end if;

      insert into public.user_profiles (id, school_id, role, full_name, email, status)
      values (v_target_user_id, p_school_id, p_staff_role, v_name, v_email, 'active')
      on conflict (id) do update
        set full_name = excluded.full_name,
            email = excluded.email,
            status = 'active',
            updated_at = now()
      where public.user_profiles.school_id = p_school_id
        and public.user_profiles.role = p_staff_role;
    end if;

    insert into public.school_staff (
      school_id,
      user_id,
      staff_role,
      full_name,
      email,
      title,
      is_active
    )
    values (
      p_school_id,
      v_target_user_id,
      p_staff_role,
      v_name,
      v_email,
      v_title,
      true
    )
    returning * into v_row;
  end if;

  return query
  select
    v_row.id,
    v_row.user_id,
    v_row.staff_role,
    v_row.full_name,
    v_row.email,
    v_row.title,
    v_row.is_active,
    (v_row.user_id is not null);
end;
$$;

create or replace function public.admin_set_staff_active(
  p_school_id uuid,
  p_staff_id uuid,
  p_is_active boolean
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_staff public.school_staff%rowtype;
begin
  if not public.is_school_admin(p_school_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_is_active is null then
    raise exception 'Active flag is required' using errcode = '22023';
  end if;

  select *
    into v_staff
  from public.school_staff ss
  where ss.school_id = p_school_id
    and ss.id = p_staff_id
  for update;

  if not found then
    raise exception 'Staff record not found' using errcode = 'P0002';
  end if;

  if not p_is_active and v_staff.user_id = auth.uid() then
    raise exception 'Administrators cannot deactivate their own account' using errcode = '22023';
  end if;

  update public.school_staff
     set is_active = p_is_active,
         updated_at = now()
   where id = v_staff.id
     and school_id = p_school_id;

  return true;
end;
$$;

create or replace function public.admin_assign_teacher_class(
  p_school_id uuid,
  p_academic_year_id uuid,
  p_class_id uuid,
  p_staff_id uuid,
  p_is_primary boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_assignment_id uuid;
begin
  if not public.is_school_admin(p_school_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.classes c
    where c.school_id = p_school_id
      and c.academic_year_id = p_academic_year_id
      and c.id = p_class_id
  ) then
    raise exception 'Class not found for school and academic year' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.school_staff ss
    where ss.school_id = p_school_id
      and ss.id = p_staff_id
      and ss.staff_role = 'teacher'
      and ss.is_active = true
  ) then
    raise exception 'Active teacher not found in this school' using errcode = '22023';
  end if;

  insert into public.teacher_class_assignments (
    school_id,
    academic_year_id,
    class_id,
    staff_id,
    is_primary
  )
  values (
    p_school_id,
    p_academic_year_id,
    p_class_id,
    p_staff_id,
    coalesce(p_is_primary, false)
  )
  on conflict (school_id, class_id, staff_id) do update
    set is_primary = excluded.is_primary,
        academic_year_id = excluded.academic_year_id
  returning id into v_assignment_id;

  return v_assignment_id;
end;
$$;

create or replace function public.admin_remove_teacher_class(
  p_school_id uuid,
  p_academic_year_id uuid,
  p_class_id uuid,
  p_staff_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_school_admin(p_school_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if exists (
    select 1
    from public.school_timetable_periods p
    where p.school_id = p_school_id
      and p.academic_year_id = p_academic_year_id
      and p.class_id = p_class_id
      and p.teacher_id = p_staff_id
  ) then
    raise exception 'Reassign or remove this teacher''s timetable periods before removing the class assignment' using errcode = '23503';
  end if;

  delete from public.teacher_class_assignments tca
  where tca.school_id = p_school_id
    and tca.academic_year_id = p_academic_year_id
    and tca.class_id = p_class_id
    and tca.staff_id = p_staff_id;

  return found;
end;
$$;

revoke all on function public.admin_provision_staff(uuid, text, text, text, text, uuid) from public, anon;
revoke all on function public.admin_set_staff_active(uuid, uuid, boolean) from public, anon;
revoke all on function public.admin_assign_teacher_class(uuid, uuid, uuid, uuid, boolean) from public, anon;
revoke all on function public.admin_remove_teacher_class(uuid, uuid, uuid, uuid) from public, anon;

grant execute on function public.admin_provision_staff(uuid, text, text, text, text, uuid) to authenticated;
grant execute on function public.admin_set_staff_active(uuid, uuid, boolean) to authenticated;
grant execute on function public.admin_assign_teacher_class(uuid, uuid, uuid, uuid, boolean) to authenticated;
grant execute on function public.admin_remove_teacher_class(uuid, uuid, uuid, uuid) to authenticated;

commit;
