-- ============================================================================
-- CLASSIO Migration 202612090004: Forward Pilot Hardening & Strict DB Boundaries
-- ============================================================================
-- Forward migration safe after 202612090001..202612090003:
--   1. Enforces verified staff invitations at the database layer (revokes direct
--      authenticated writes on school_staff, rejects p_user_id in
--      admin_provision_staff, and verifies accepted staff_invitations via trigger).
--   2. Preserves attendance_drafts.base_version across edits and requires
--      explicit reconciliation or discard after a version conflict.
--   3. Preserves the last approved recap live while a replacement awaits review.
--   4. Enforces two-role staff-only pilot boundaries directly in PostgreSQL
--      (helpers, RLS policies, and direct family/guardian/messaging RPCs).
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 1. Pilot Mode Database Setting (Default ON for two-role staff-only pilot)
-- ----------------------------------------------------------------------------
create table if not exists public.deployment_settings (
  key text primary key,
  bool_value boolean not null,
  updated_at timestamptz not null default now()
);

alter table public.deployment_settings enable row level security;
revoke all on public.deployment_settings from public, anon, authenticated;

insert into public.deployment_settings (key, bool_value)
values ('staff_only_pilot', true)
on conflict (key) do update
  set bool_value = excluded.bool_value,
      updated_at = now();

create or replace function public.is_staff_only_pilot_mode()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (select ds.bool_value from public.deployment_settings ds where ds.key = 'staff_only_pilot'),
    true
  );
$$;

revoke all on function public.is_staff_only_pilot_mode() from public;
grant execute on function public.is_staff_only_pilot_mode() to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. Database-Layer Enforcement of Verified Staff Invitations
-- ----------------------------------------------------------------------------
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
set search_path = public, pg_temp
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := btrim(coalesce(p_full_name, ''));
  v_title text := btrim(coalesce(p_title, ''));
  v_existing public.school_staff%rowtype;
  v_row public.school_staff%rowtype;
begin
  if not public.is_school_admin(p_school_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_user_id is not null then
    raise exception 'Direct Auth user linking is disabled; staff must accept a verified invitation' using errcode = '42501';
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

    update public.school_staff
       set full_name = v_name,
           email = v_email,
           title = v_title,
           updated_at = now()
     where id = v_existing.id
    returning * into v_row;
  else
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
      null,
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

-- Revoke direct PostgREST INSERT/UPDATE/DELETE privileges on school_staff from authenticated callers.
revoke insert, update, delete on public.school_staff from anon, authenticated;
drop policy if exists "School admin manages staff" on public.school_staff;
drop policy if exists "School admin reads school staff" on public.school_staff;
create policy "School admin reads school staff" on public.school_staff
  for select to authenticated
  using (public.is_school_admin(school_id));

-- Update redeem_staff_invitation so accepted staff_invitations state is recorded
-- before linking school_staff.user_id, allowing a strict AFTER trigger on school_staff.
create or replace function public.redeem_staff_invitation(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_user_email text;
  v_email_confirmed timestamptz;
  v_token_hash text;
  v_lookup record;
  v_inv public.staff_invitations%rowtype;
  v_staff public.school_staff%rowtype;
  v_school_status text;
  v_profile public.user_profiles%rowtype;
  v_rows integer;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_token is null or length(trim(p_token)) < 16 then
    raise exception 'Invalid invitation token format' using errcode = '22023';
  end if;

  v_token_hash := encode(digest(convert_to(p_token, 'utf8'), 'sha256'), 'hex');

  select u.email, u.email_confirmed_at
    into v_user_email, v_email_confirmed
  from auth.users u
  where u.id = v_uid;

  if not found then
    raise exception 'Authenticated user record not found' using errcode = '42501';
  end if;

  select si.id, si.school_id, si.staff_id
    into v_lookup
  from public.staff_invitations si
  where si.token_hash = v_token_hash;

  if not found then
    raise exception 'Invalid staff invitation token' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.families f where f.auth_user_id = v_uid) then
    raise exception 'Account is already bound to a family profile' using errcode = '23505';
  end if;

  if exists (select 1 from public.school_staff ss where ss.user_id = v_uid and ss.id <> v_lookup.staff_id) then
    raise exception 'Account is already linked to another staff record' using errcode = '23505';
  end if;

  -- Lock order: school_staff -> staff_invitations
  select *
    into v_staff
  from public.school_staff ss
  where ss.school_id = v_lookup.school_id
    and ss.id = v_lookup.staff_id
  for update;

  if not found or not v_staff.is_active or v_staff.user_id is not null then
    raise exception 'Staff account is inactive or already activated' using errcode = 'P0005';
  end if;

  select *
    into v_inv
  from public.staff_invitations si
  where si.id = v_lookup.id
  for update;

  if not found or v_inv.status <> 'pending' or v_inv.revoked_at is not null or v_inv.accepted_at is not null then
    raise exception 'Staff invitation is no longer active' using errcode = 'P0003';
  end if;

  if v_inv.expires_at <= now() then
    raise exception 'Staff invitation has expired' using errcode = 'P0004';
  end if;

  select s.status into v_school_status
  from public.schools s
  where s.id = v_inv.school_id;

  if v_school_status is distinct from 'active' then
    raise exception 'School is not active' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.user_profiles up
    join public.school_staff iss
      on iss.school_id = up.school_id
     and iss.user_id = up.id
     and iss.staff_role = up.role
    where up.id = v_inv.invited_by
      and up.school_id = v_inv.school_id
      and up.role = 'school_admin'
      and up.status = 'active'
      and iss.staff_role = 'school_admin'
      and iss.is_active = true
  ) then
    raise exception 'Invitation issuer is no longer an active school administrator' using errcode = '42501';
  end if;

  if v_email_confirmed is null or lower(coalesce(v_user_email, '')) <> lower(v_inv.recipient_email) then
    raise exception 'Confirmed email does not match invited staff email' using errcode = '42501';
  end if;

  select *
    into v_profile
  from public.user_profiles up
  where up.id = v_uid
  for update;

  if found and (v_profile.school_id <> v_inv.school_id or v_profile.role <> v_staff.staff_role) then
    raise exception 'Conflicting user profile for this account' using errcode = '23505';
  end if;

  insert into public.user_profiles (id, school_id, role, full_name, email, status)
  values (v_uid, v_inv.school_id, v_staff.staff_role, v_staff.full_name, lower(v_user_email), 'active')
  on conflict (id) do update
    set full_name = excluded.full_name,
        email = excluded.email,
        status = 'active',
        updated_at = now()
  where public.user_profiles.school_id = v_inv.school_id
    and public.user_profiles.role = v_staff.staff_role;

  update public.staff_invitations
     set status = 'accepted',
         accepted_at = now(),
         accepted_by_user_id = v_uid
   where id = v_inv.id
     and status = 'pending';
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Failed to mark staff invitation accepted' using errcode = 'P0003';
  end if;

  update public.school_staff
     set user_id = v_uid,
         updated_at = now()
   where id = v_staff.id
     and school_id = v_inv.school_id
     and user_id is null;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Failed to link staff account' using errcode = 'P0005';
  end if;

  return jsonb_build_object(
    'school_id', v_inv.school_id,
    'staff_id', v_staff.id,
    'staff_role', v_staff.staff_role,
    'status', 'active'
  );
end;
$$;

create or replace function public.enforce_verified_staff_invite_link()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.user_id is null then
    return new;
  end if;

  if tg_op = 'UPDATE' and new.user_id is not distinct from old.user_id then
    return new;
  end if;

  -- Enforce invitation acceptance for every API/JWT/role write path (and whenever a non-seed session links user_id).
  if current_user in ('authenticated', 'anon', 'service_role', 'authenticator')
     or nullif(current_setting('request.jwt.claims', true), '') is not null then
    if not exists (
      select 1
      from public.staff_invitations si
      where si.school_id = new.school_id
        and si.staff_id = new.id
        and si.status = 'accepted'
        and si.accepted_by_user_id = new.user_id
        and si.accepted_at is not null
        and lower(si.recipient_email) = lower(new.email)
    ) then
      raise exception 'Staff account linkage requires an accepted verified staff invitation' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_verified_staff_invite_link() from public, anon, authenticated;

drop trigger if exists trg_enforce_verified_staff_invite_link on public.school_staff;
create trigger trg_enforce_verified_staff_invite_link
  after insert or update of user_id on public.school_staff
  for each row execute function public.enforce_verified_staff_invite_link();

-- ----------------------------------------------------------------------------
-- 3. Preserve Register Draft Base Version & Require Conflict Reconciliation
-- ----------------------------------------------------------------------------
drop function if exists public.save_class_attendance_draft(uuid, uuid, date, integer, jsonb);

create or replace function public.save_class_attendance_draft(
  p_school_id uuid,
  p_class_id uuid,
  p_attendance_date date,
  p_base_version integer,
  p_marks jsonb,
  p_reconcile boolean default false
)
returns timestamptz
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_year_id uuid;
  v_staff_id uuid;
  v_current_version integer := 0;
  v_updated_at timestamptz;
begin
  if not (public.is_school_admin(p_school_id) or public.is_assigned_teacher(p_school_id, p_class_id)) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_attendance_date is distinct from v_today then
    raise exception 'Live attendance drafts apply only to today in India time' using errcode = '22023';
  end if;

  if p_marks is null or jsonb_typeof(p_marks) <> 'array' then
    raise exception 'Draft marks must be a JSON array' using errcode = '22023';
  end if;

  select c.academic_year_id
    into v_year_id
  from public.classes c
  join public.academic_years y on y.school_id = c.school_id and y.id = c.academic_year_id
  where c.school_id = p_school_id
    and c.id = p_class_id
    and y.is_current = true;

  if not found then
    raise exception 'Class is not in the current academic year' using errcode = '22023';
  end if;

  select ss.id
    into v_staff_id
  from public.school_staff ss
  where ss.school_id = p_school_id
    and ss.user_id = auth.uid()
    and ss.is_active = true;

  if not found then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select r.version
    into v_current_version
  from public.class_attendance_registers r
  where r.school_id = p_school_id
    and r.class_id = p_class_id
    and r.attendance_date = p_attendance_date
  for share;

  v_current_version := coalesce(v_current_version, 0);

  if p_base_version is not null and (p_base_version < 0 or p_base_version > v_current_version) then
    raise exception 'Register changed since draft started; review latest marks and reconcile' using errcode = '40001';
  end if;

  if coalesce(p_reconcile, false) and coalesce(p_base_version, -1) <> v_current_version then
    raise exception 'Register changed while reconciling; refresh and try again' using errcode = '40001';
  end if;

  insert into public.attendance_drafts (
    school_id,
    academic_year_id,
    class_id,
    attendance_date,
    staff_id,
    marks,
    base_version,
    updated_at
  )
  values (
    p_school_id,
    v_year_id,
    p_class_id,
    p_attendance_date,
    v_staff_id,
    p_marks,
    coalesce(p_base_version, v_current_version),
    clock_timestamp()
  )
  on conflict (school_id, class_id, attendance_date, staff_id) do update
    set marks = excluded.marks,
        base_version = case
          when coalesce(p_reconcile, false) then v_current_version
          else public.attendance_drafts.base_version
        end,
        updated_at = clock_timestamp()
  returning updated_at into v_updated_at;

  return v_updated_at;
end;
$$;

create or replace function public.discard_class_attendance_draft(
  p_school_id uuid,
  p_class_id uuid,
  p_attendance_date date
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_staff_id uuid;
begin
  if not (public.is_school_admin(p_school_id) or public.is_assigned_teacher(p_school_id, p_class_id)) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_attendance_date is distinct from v_today then
    raise exception 'Live attendance drafts apply only to today in India time' using errcode = '22023';
  end if;

  select ss.id
    into v_staff_id
  from public.school_staff ss
  where ss.school_id = p_school_id
    and ss.user_id = auth.uid()
    and ss.is_active = true;

  if not found then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  delete from public.attendance_drafts d
  where d.school_id = p_school_id
    and d.class_id = p_class_id
    and d.attendance_date = p_attendance_date
    and d.staff_id = v_staff_id;

  return found;
end;
$$;

create or replace function public.save_class_attendance_register(
  p_school_id uuid,
  p_class_id uuid,
  p_attendance_date date,
  p_expected_version integer,
  p_entries jsonb,
  p_request_id uuid,
  p_reason text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_year_id uuid;
  v_staff_id uuid;
  v_reg public.class_attendance_registers%rowtype;
  v_sub public.class_attendance_register_submissions%rowtype;
  v_payload_hash text;
  v_expected_count integer;
  v_entry_count integer;
  v_matched_count integer;
  v_new_version integer;
  v_corrections integer := 0;
  v_item record;
  v_prev text;
begin
  if not (public.is_school_admin(p_school_id) or public.is_assigned_teacher(p_school_id, p_class_id)) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_request_id is null
     or p_expected_version is null
     or p_expected_version < 0
     or p_attendance_date is null
     or length(v_reason) > 300
     or p_entries is null
     or jsonb_typeof(p_entries) <> 'array' then
    raise exception 'Invalid register payload' using errcode = '22023';
  end if;

  if p_attendance_date is distinct from v_today then
    raise exception 'Live attendance register is available only for today in India time' using errcode = '22023';
  end if;

  select c.academic_year_id
    into v_year_id
  from public.classes c
  join public.academic_years y on y.school_id = c.school_id and y.id = c.academic_year_id
  where c.school_id = p_school_id
    and c.id = p_class_id
    and y.is_current = true;

  if not found then
    raise exception 'Class is not in the current academic year' using errcode = '22023';
  end if;

  select ss.id
    into v_staff_id
  from public.school_staff ss
  where ss.school_id = p_school_id
    and ss.user_id = auth.uid()
    and ss.is_active = true;

  if not found then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select encode(
    digest(
      convert_to(
        p_class_id::text || '|' || p_attendance_date::text || '|' || p_expected_version::text || '|' || v_reason || '|' ||
        coalesce((
          select string_agg((elem ->> 'enrollment_id') || ':' || (elem ->> 'status'), ',' order by elem ->> 'enrollment_id')
          from jsonb_array_elements(p_entries) elem
        ), ''),
        'utf8'
      ),
      'sha256'
    ),
    'hex'
  ) into v_payload_hash;

  perform pg_advisory_xact_lock(hashtextextended(p_school_id::text || ':' || p_request_id::text, 0));

  insert into public.class_attendance_registers (
    school_id, academic_year_id, class_id, attendance_date, version
  )
  values (p_school_id, v_year_id, p_class_id, p_attendance_date, 0)
  on conflict (school_id, class_id, attendance_date) do nothing;

  select *
    into v_reg
  from public.class_attendance_registers r
  where r.school_id = p_school_id
    and r.class_id = p_class_id
    and r.attendance_date = p_attendance_date
  for update;

  select *
    into v_sub
  from public.class_attendance_register_submissions s
  where s.school_id = p_school_id
    and s.request_id = p_request_id;

  if found then
    if v_sub.payload_hash = v_payload_hash then
      return jsonb_build_object(
        'version', v_sub.result_version,
        'saved_count', v_sub.saved_count,
        'correction_count', v_sub.correction_count,
        'idempotent', true
      );
    end if;
    raise exception 'Request identifier already used for a different register payload' using errcode = '22023';
  end if;

  if v_reg.version <> p_expected_version then
    raise exception 'Register changed since last load; refresh and review changes' using errcode = '40001';
  end if;

  if exists (
    select 1
    from public.attendance_drafts d
    where d.school_id = p_school_id
      and d.class_id = p_class_id
      and d.attendance_date = p_attendance_date
      and d.staff_id = v_staff_id
      and d.base_version < v_reg.version
  ) then
    raise exception 'Retained draft is out of date with register v%; reconcile or discard your draft before saving', v_reg.version using errcode = '40001';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_entries) elem
    where coalesce(elem ->> 'enrollment_id', '') !~ '^[0-9a-fA-F-]{36}$'
       or coalesce(elem ->> 'status', '') not in ('present', 'absent', 'not_marked')
  ) then
    raise exception 'Invalid attendance entry format' using errcode = '22023';
  end if;

  select count(*), count(distinct (elem ->> 'enrollment_id')::uuid)
    into v_entry_count, v_matched_count
  from jsonb_array_elements(p_entries) elem;

  if v_entry_count <> v_matched_count then
    raise exception 'Duplicate pupils in register submission' using errcode = '22023';
  end if;

  select count(*)
    into v_expected_count
  from public.student_enrollments e
  join public.students s on s.school_id = e.school_id and s.id = e.student_id
  where e.school_id = p_school_id
    and e.academic_year_id = v_year_id
    and e.class_id = p_class_id
    and e.status = 'active'
    and s.status = 'active'
    and e.enrolled_at <= v_today
    and (e.ended_at is null or e.ended_at >= v_today);

  if v_expected_count = 0 then
    raise exception 'No active enrolled pupils in this class' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_entries) elem
    where not exists (
      select 1
      from public.student_enrollments e
      join public.students s on s.school_id = e.school_id and s.id = e.student_id
      where e.school_id = p_school_id
        and e.id = (elem ->> 'enrollment_id')::uuid
        and e.academic_year_id = v_year_id
        and e.class_id = p_class_id
        and e.status = 'active'
        and s.status = 'active'
        and e.enrolled_at <= v_today
        and (e.ended_at is null or e.ended_at >= v_today)
    )
  ) then
    raise exception 'Register contains an unauthorized or inactive pupil' using errcode = '42501';
  end if;

  if v_entry_count <> v_expected_count then
    raise exception 'Full class register must include every active pupil' using errcode = '22023';
  end if;

  v_new_version := v_reg.version + 1;

  for v_item in
    select (elem ->> 'enrollment_id')::uuid as enrollment_id, (elem ->> 'status') as new_status
    from jsonb_array_elements(p_entries) elem
  loop
    select pa.status
      into v_prev
    from public.pupil_attendance pa
    where pa.school_id = p_school_id
      and pa.enrollment_id = v_item.enrollment_id
      and pa.attendance_date = p_attendance_date
    for update;

    if not found then
      v_prev := null;
    end if;

    insert into public.pupil_attendance (school_id, enrollment_id, attendance_date, status, recorded_by, updated_at)
    values (p_school_id, v_item.enrollment_id, p_attendance_date, v_item.new_status, auth.uid(), clock_timestamp())
    on conflict (school_id, enrollment_id, attendance_date) do update
      set status = excluded.status,
          recorded_by = excluded.recorded_by,
          updated_at = clock_timestamp();

    if v_prev is distinct from v_item.new_status then
      insert into public.attendance_corrections (
        school_id, enrollment_id, class_id, attendance_date, previous_status, new_status, reason, changed_by, register_version
      )
      values (
        p_school_id, v_item.enrollment_id, p_class_id, p_attendance_date, v_prev, v_item.new_status, v_reason, auth.uid(), v_new_version
      );
      v_corrections := v_corrections + 1;
    end if;
  end loop;

  update public.class_attendance_registers
     set version = v_new_version,
         last_saved_by = auth.uid(),
         last_saved_at = clock_timestamp(),
         updated_at = clock_timestamp()
   where id = v_reg.id;

  delete from public.attendance_drafts
  where school_id = p_school_id
    and class_id = p_class_id
    and attendance_date = p_attendance_date
    and staff_id = v_staff_id;

  insert into public.class_attendance_register_submissions (
    school_id, request_id, class_id, attendance_date, payload_hash, result_version, saved_count, correction_count
  )
  values (
    p_school_id, p_request_id, p_class_id, p_attendance_date, v_payload_hash, v_new_version, v_entry_count, v_corrections
  );

  return jsonb_build_object(
    'version', v_new_version,
    'saved_count', v_entry_count,
    'correction_count', v_corrections,
    'idempotent', false
  );
end;
$$;

create or replace function public.get_class_attendance_state(
  p_school_id uuid,
  p_class_id uuid,
  p_attendance_date date
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_version integer := 0;
  v_last_saved_at timestamptz := null;
  v_staff_id uuid;
  v_draft jsonb := null;
  v_marks jsonb := '{}'::jsonb;
  v_corrections jsonb := '[]'::jsonb;
begin
  if not (public.is_school_admin(p_school_id) or public.is_assigned_teacher(p_school_id, p_class_id)) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not public.is_school_admin(p_school_id) and p_attendance_date is distinct from v_today then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select r.version, r.last_saved_at
    into v_version, v_last_saved_at
  from public.class_attendance_registers r
  where r.school_id = p_school_id
    and r.class_id = p_class_id
    and r.attendance_date = p_attendance_date;

  if not found then
    v_version := 0;
    v_last_saved_at := null;
  end if;

  select ss.id
    into v_staff_id
  from public.school_staff ss
  where ss.school_id = p_school_id
    and ss.user_id = auth.uid()
    and ss.is_active = true;

  if v_staff_id is not null then
    select jsonb_build_object(
      'marks', d.marks,
      'base_version', d.base_version,
      'conflict', (d.base_version < coalesce(v_version, 0)),
      'updated_at', d.updated_at
    )
      into v_draft
    from public.attendance_drafts d
    where d.school_id = p_school_id
      and d.class_id = p_class_id
      and d.attendance_date = p_attendance_date
      and d.staff_id = v_staff_id;
  end if;

  select coalesce(jsonb_object_agg(pa.enrollment_id::text, pa.status), '{}'::jsonb)
    into v_marks
  from public.pupil_attendance pa
  join public.student_enrollments e on e.school_id = pa.school_id and e.id = pa.enrollment_id
  where pa.school_id = p_school_id
    and e.class_id = p_class_id
    and e.status = 'active'
    and pa.attendance_date = p_attendance_date;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', c.id,
      'enrollment_id', c.enrollment_id,
      'pupil_name', s.full_name,
      'previous_status', c.previous_status,
      'new_status', c.new_status,
      'reason', c.reason,
      'changed_by_name', coalesce(up.full_name, 'Staff'),
      'register_version', c.register_version,
      'created_at', c.created_at
    )
    order by c.created_at desc
  ), '[]'::jsonb)
    into v_corrections
  from (
    select *
    from public.attendance_corrections ac
    where ac.school_id = p_school_id
      and ac.class_id = p_class_id
      and ac.attendance_date = p_attendance_date
    order by ac.created_at desc
    limit 50
  ) c
  join public.student_enrollments e on e.school_id = c.school_id and e.id = c.enrollment_id
  join public.students s on s.school_id = e.school_id and s.id = e.student_id
  left join public.user_profiles up on up.school_id = c.school_id and up.id = c.changed_by;

  return jsonb_build_object(
    'version', coalesce(v_version, 0),
    'last_saved_at', v_last_saved_at,
    'conflict', coalesce((v_draft ->> 'conflict')::boolean, false),
    'draft', v_draft,
    'marks', v_marks,
    'corrections', v_corrections
  );
end;
$$;

revoke all on function public.save_class_attendance_draft(uuid, uuid, date, integer, jsonb, boolean) from public, anon;
revoke all on function public.discard_class_attendance_draft(uuid, uuid, date) from public, anon;
grant execute on function public.save_class_attendance_draft(uuid, uuid, date, integer, jsonb, boolean) to authenticated;
grant execute on function public.discard_class_attendance_draft(uuid, uuid, date) to authenticated;

-- ----------------------------------------------------------------------------
-- 4. Replacement Recaps (Keep Last Approved Visible Until Approved)
-- ----------------------------------------------------------------------------
alter table public.school_learning_posts
  add column if not exists replaces_post_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'school_learning_posts_replaces_post_fkey'
  ) then
    alter table public.school_learning_posts
      add constraint school_learning_posts_replaces_post_fkey
      foreign key (school_id, replaces_post_id)
      references public.school_learning_posts(school_id, id)
      on delete restrict;
  end if;
end
$$;

alter table public.school_learning_posts
  drop constraint if exists school_learning_posts_no_self_replace;
alter table public.school_learning_posts
  add constraint school_learning_posts_no_self_replace
  check (replaces_post_id is null or replaces_post_id <> id);

create unique index if not exists idx_learning_posts_one_open_replacement
  on public.school_learning_posts (school_id, replaces_post_id)
  where replaces_post_id is not null
    and status in ('draft', 'pending_approval', 'changes_requested');

drop function if exists public.save_learning_post_idempotent(uuid, uuid, uuid, text, text, text, date, text, uuid, uuid, timestamptz);

create or replace function public.save_learning_post_idempotent(
  p_school_id uuid,
  p_year_id uuid,
  p_class_id uuid,
  p_kind text,
  p_title text,
  p_body text,
  p_due_date date,
  p_location text,
  p_request_id uuid,
  p_id uuid default null,
  p_expected_updated_at timestamptz default null,
  p_replaces_post_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_staff uuid;
  v_result uuid;
  v_admin boolean := public.is_school_admin(p_school_id);
  v_old public.school_learning_posts%rowtype;
  v_target public.school_learning_posts%rowtype;
  v_req public.learning_post_write_requests%rowtype;
  v_post public.school_learning_posts%rowtype;
  v_payload_hash text;
  v_rev integer;
begin
  if not v_admin and (p_class_id is null or not public.is_assigned_teacher(p_school_id, p_class_id)) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not exists (select 1 from public.academic_years where school_id = p_school_id and id = p_year_id and is_current) then
    raise exception 'Year not current' using errcode = '22023';
  end if;

  if p_request_id is null then
    raise exception 'Request identifier is required' using errcode = '22023';
  end if;

  select id into v_staff
  from public.school_staff
  where school_id = p_school_id and user_id = auth.uid() and is_active
  for update;

  if v_staff is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  v_payload_hash := encode(
    digest(
      convert_to(
        coalesce(p_id::text, 'new') || '|' ||
        coalesce(p_replaces_post_id::text, '') || '|' ||
        p_year_id::text || '|' ||
        coalesce(p_class_id::text, '') || '|' ||
        coalesce(p_kind, '') || '|' ||
        btrim(coalesce(p_title, '')) || '|' ||
        btrim(coalesce(p_body, '')) || '|' ||
        coalesce(p_due_date::text, '') || '|' ||
        btrim(coalesce(p_location, '')),
        'utf8'
      ),
      'sha256'
    ),
    'hex'
  );

  select *
    into v_req
  from public.learning_post_write_requests wr
  where wr.school_id = p_school_id
    and wr.author_staff_id = v_staff
    and wr.request_id = p_request_id;

  if found then
    if v_req.payload_hash = v_payload_hash then
      return v_req.post_id;
    end if;
    raise exception 'Request identifier already used for a different recap payload' using errcode = '22023';
  end if;

  if p_id is null then
    if p_replaces_post_id is not null then
      select *
        into v_target
      from public.school_learning_posts slp
      where slp.school_id = p_school_id
        and slp.id = p_replaces_post_id
      for share;

      if not found
         or v_target.status <> 'approved'
         or v_target.academic_year_id <> p_year_id
         or v_target.class_id is distinct from p_class_id
         or v_target.kind <> p_kind then
        raise exception 'Replacement requires an approved recap in the same school, year, class, and type' using errcode = '22023';
      end if;
    end if;

    select *
      into v_old
    from public.school_learning_posts slp
    where slp.school_id = p_school_id
      and slp.author_staff_id = v_staff
      and slp.request_id = p_request_id;

    if found then
      if v_old.academic_year_id = p_year_id
         and v_old.class_id is not distinct from p_class_id
         and v_old.replaces_post_id is not distinct from p_replaces_post_id
         and v_old.kind = p_kind
         and v_old.title = btrim(coalesce(p_title, ''))
         and v_old.body = btrim(coalesce(p_body, ''))
         and v_old.due_date is not distinct from p_due_date
         and v_old.event_location = btrim(coalesce(p_location, '')) then
        return v_old.id;
      end if;
      raise exception 'Request identifier already used for a different recap payload' using errcode = '22023';
    end if;

    insert into public.school_learning_posts (
      school_id, academic_year_id, class_id, author_staff_id, kind, title, body, due_date, event_location, request_id, replaces_post_id
    )
    values (
      p_school_id, p_year_id, p_class_id, v_staff, p_kind, btrim(p_title), btrim(p_body), p_due_date, btrim(coalesce(p_location, '')), p_request_id, p_replaces_post_id
    )
    returning * into v_post;
    v_result := v_post.id;
  else
    update public.school_learning_posts
       set title = btrim(p_title),
           body = btrim(p_body),
           due_date = p_due_date,
           event_location = btrim(coalesce(p_location, '')),
           updated_at = clock_timestamp()
     where id = p_id
       and school_id = p_school_id
       and academic_year_id = p_year_id
       and class_id is not distinct from p_class_id
       and kind = p_kind
       and (p_replaces_post_id is null or replaces_post_id is not distinct from p_replaces_post_id)
       and (v_admin or author_staff_id = v_staff)
       and status in ('draft', 'changes_requested')
       and updated_at = p_expected_updated_at
    returning * into v_post;

    if not found then
      raise exception 'Post changed or is not editable' using errcode = '40001';
    end if;
    v_result := v_post.id;
  end if;

  select coalesce(max(r.revision_number), 0) + 1
    into v_rev
  from public.learning_post_revisions r
  where r.school_id = p_school_id
    and r.post_id = v_result;

  insert into public.learning_post_revisions (
    school_id, post_id, revision_number, kind, title, body, due_date, event_location, status, edited_by
  )
  values (
    p_school_id, v_result, v_rev, v_post.kind, v_post.title, v_post.body, v_post.due_date, v_post.event_location, v_post.status, auth.uid()
  );

  insert into public.learning_post_write_requests (
    school_id, author_staff_id, request_id, post_id, payload_hash
  )
  values (
    p_school_id, v_staff, p_request_id, v_result, v_payload_hash
  );

  return v_result;
end;
$$;

revoke all on function public.save_learning_post_idempotent(uuid, uuid, uuid, text, text, text, date, text, uuid, uuid, timestamptz, uuid) from public, anon;
grant execute on function public.save_learning_post_idempotent(uuid, uuid, uuid, text, text, text, date, text, uuid, uuid, timestamptz, uuid) to authenticated;

create or replace function public.transition_learning_post(
  p_school_id uuid,
  p_post_id uuid,
  p_status text,
  p_note text,
  p_expected_updated_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  p public.school_learning_posts%rowtype;
  v_replaced public.school_learning_posts%rowtype;
  v_replaces_id uuid;
  admin boolean := public.is_school_admin(p_school_id);
  author boolean;
  v_rev integer;
  v_replaced_rev integer;
  v_decision text;
begin
  select replaces_post_id
    into v_replaces_id
  from public.school_learning_posts
  where school_id = p_school_id and id = p_post_id;

  if v_replaces_id is not null then
    perform 1
    from public.school_learning_posts
    where school_id = p_school_id
      and id in (p_post_id, v_replaces_id)
    order by id
    for update;
  end if;

  select * into p from public.school_learning_posts where school_id = p_school_id and id = p_post_id for update;
  if not found or p.updated_at is distinct from p_expected_updated_at then
    raise exception 'Post changed or not found' using errcode = '40001';
  end if;
  author := exists(select 1 from public.school_staff t where t.school_id = p.school_id and t.id = p.author_staff_id and t.user_id = auth.uid() and t.is_active)
            and (admin or public.is_assigned_teacher(p.school_id, p.class_id));
  if not exists(select 1 from public.academic_years y where y.school_id = p.school_id and y.id = p.academic_year_id and y.is_current) then
    raise exception 'Year not current' using errcode = '22023';
  end if;
  if not (admin or author) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_status = 'pending_approval' and p.status in ('draft', 'changes_requested') and (admin or author) then
    update public.school_learning_posts set status = p_status, review_note = '', updated_at = clock_timestamp() where id = p.id;
    v_decision := 'submitted';
  elsif admin and p_status in ('approved', 'changes_requested') and p.status = 'pending_approval' then
    if p_status = 'approved' and p.replaces_post_id is not null then
      select *
        into v_replaced
      from public.school_learning_posts
      where school_id = p.school_id
        and id = p.replaces_post_id
      for update;

      if found and v_replaced.status = 'approved' then
        update public.school_learning_posts
           set status = 'archived',
               updated_at = clock_timestamp()
         where id = v_replaced.id;

        select coalesce(max(r.revision_number), 1)
          into v_replaced_rev
        from public.learning_post_revisions r
        where r.school_id = p.school_id
          and r.post_id = v_replaced.id;

        insert into public.learning_post_reviews (
          school_id, post_id, revision_number, from_status, to_status, decision, review_note, decided_by
        )
        values (
          p.school_id, v_replaced.id, v_replaced_rev, 'approved', 'archived', 'archived', 'Superseded by approved replacement', auth.uid()
        );
      end if;
    end if;

    update public.school_learning_posts
       set status = p_status,
           review_note = btrim(coalesce(p_note, '')),
           approved_by = case when p_status = 'approved' then auth.uid() end,
           approved_at = case when p_status = 'approved' then now() end,
           updated_at = clock_timestamp()
     where id = p.id;
    v_decision := p_status;
  elsif admin and p_status = 'archived' and p.status = 'approved' then
    update public.school_learning_posts set status = 'archived', updated_at = clock_timestamp() where id = p.id;
    v_decision := 'archived';
  else
    raise exception 'Invalid status transition' using errcode = '22023';
  end if;

  select coalesce(max(r.revision_number), 1)
    into v_rev
  from public.learning_post_revisions r
  where r.school_id = p.school_id
    and r.post_id = p.id;

  insert into public.learning_post_reviews (
    school_id, post_id, revision_number, from_status, to_status, decision, review_note, decided_by
  )
  values (
    p.school_id, p.id, v_rev, p.status, p_status, v_decision, btrim(coalesce(p_note, '')), auth.uid()
  );

  return true;
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. Block Family Access in Pilot Mode (Helpers, Table RLS, and Direct RPCs)
-- ----------------------------------------------------------------------------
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
    and (not public.is_staff_only_pilot_mode() or up.role in ('school_admin', 'teacher'))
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
    and (not public.is_staff_only_pilot_mode() or up.role in ('school_admin', 'teacher'))
  limit 1;
$$;

create or replace function public.current_active_family_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when public.is_staff_only_pilot_mode() then null
    else (
      select f.id
      from public.schools s
      join public.families f
        on f.school_id = s.id
      join public.user_profiles up
        on up.id = f.auth_user_id
       and up.school_id = f.school_id
      where s.status = 'active'
        and f.auth_user_id = auth.uid()
        and f.status = 'active'
        and up.role = 'family'
        and up.status = 'active'
      limit 1
    )
  end;
$$;

create or replace function public.is_verified_family_for_student(p_school_id uuid, p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select not public.is_staff_only_pilot_mode() and exists (
    select 1
    from public.schools s
    join public.families f
      on f.school_id = s.id
    join public.user_profiles up
      on up.id = f.auth_user_id
     and up.school_id = f.school_id
    join public.family_student_links fsl
      on fsl.school_id = f.school_id
     and fsl.family_id = f.id
    where s.id = p_school_id
      and s.status = 'active'
      and f.auth_user_id = auth.uid()
      and f.status = 'active'
      and up.role = 'family'
      and up.status = 'active'
      and fsl.student_id = p_student_id
      and fsl.status = 'verified'
  );
$$;

create or replace function public.is_teacher_authorized_for_guardian(
  p_school_id uuid,
  p_family_id uuid,
  p_guardian_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select not public.is_staff_only_pilot_mode() and exists (
    select 1
    from public.family_guardians fg
    join public.families f
      on f.school_id = fg.school_id
     and f.id = fg.family_id
     and f.status = 'active'
    join public.family_student_links fsl
      on fsl.school_id = fg.school_id
     and fsl.family_id = fg.family_id
     and fsl.status = 'verified'
    where fg.school_id = p_school_id
      and fg.family_id = p_family_id
      and fg.id = p_guardian_id
      and public.is_teacher_for_student(fsl.school_id, fsl.student_id)
      and not exists (
        select 1
        from public.student_guardian_links sgl_r
        where sgl_r.school_id = fg.school_id
          and sgl_r.student_id = fsl.student_id
          and sgl_r.guardian_id = fg.id
          and sgl_r.contact_role = 'custody_restricted'
      )
      and (
        fg.is_primary_contact = true
        or exists (
          select 1
          from public.student_guardian_links sgl
          where sgl.school_id = fg.school_id
            and sgl.student_id = fsl.student_id
            and sgl.family_id = fg.family_id
            and sgl.guardian_id = fg.id
            and sgl.contact_role in ('primary', 'emergency', 'pickup')
        )
      )
  );
$$;

create or replace function public.is_family_for_current_class(p_school_id uuid, p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select not public.is_staff_only_pilot_mode() and exists (
    select 1 from public.student_enrollments e
    join public.academic_years y on y.school_id = e.school_id and y.id = e.academic_year_id
    join public.students s on s.school_id = e.school_id and s.id = e.student_id
    where e.school_id = p_school_id
      and e.class_id = p_class_id
      and y.is_current
      and s.status = 'active'
      and e.status = 'active'
      and e.enrolled_at <= (now() at time zone 'Asia/Kolkata')::date
      and (e.ended_at is null or e.ended_at >= (now() at time zone 'Asia/Kolkata')::date)
      and public.is_verified_family_for_student(e.school_id, e.student_id)
  );
$$;

create or replace function public.family_teacher_relationship_valid(
  p_school uuid,
  p_enrollment uuid,
  p_family uuid,
  p_teacher uuid
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select not public.is_staff_only_pilot_mode() and exists (
    select 1 from public.student_enrollments e
    join public.students s on s.school_id = e.school_id and s.id = e.student_id
    join public.academic_years y on y.school_id = e.school_id and y.id = e.academic_year_id
    join public.schools sc on sc.id = e.school_id
    join public.family_student_links l on l.school_id = e.school_id and l.student_id = e.student_id
    join public.families f on f.school_id = l.school_id and f.id = l.family_id
    join public.user_profiles fp on fp.school_id = f.school_id and fp.id = f.auth_user_id
    join public.school_staff t on t.school_id = e.school_id and t.id = p_teacher
    join public.user_profiles tp on tp.school_id = t.school_id and tp.id = t.user_id
    where e.school_id = p_school
      and e.id = p_enrollment
      and l.family_id = p_family
      and sc.status = 'active'
      and y.is_current
      and s.status = 'active'
      and e.status = 'active'
      and e.enrolled_at <= (now() at time zone 'Asia/Kolkata')::date
      and (e.ended_at is null or e.ended_at >= (now() at time zone 'Asia/Kolkata')::date)
      and l.status = 'verified'
      and f.status = 'active'
      and fp.role = 'family'
      and fp.status = 'active'
      and t.staff_role = 'teacher'
      and t.is_active
      and tp.role = 'teacher'
      and tp.status = 'active'
  );
$$;

create or replace function public.can_access_family_teacher_thread(p_school uuid, p_thread uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select not public.is_staff_only_pilot_mode() and exists (
    select 1 from public.family_teacher_threads t
    join public.families f on f.school_id = t.school_id and f.id = t.family_id
    join public.school_staff ss on ss.school_id = t.school_id and ss.id = t.teacher_id
    join public.student_enrollments e on e.school_id = t.school_id and e.id = t.enrollment_id
    where t.school_id = p_school
      and t.id = p_thread
      and public.family_teacher_relationship_valid(t.school_id, t.enrollment_id, t.family_id, t.teacher_id)
      and (f.auth_user_id = auth.uid() or ss.user_id = auth.uid())
      and (
        t.opened_by = 'family'
        or exists (
          select 1 from public.teacher_class_assignments a
          where a.school_id = e.school_id
            and a.class_id = e.class_id
            and a.staff_id = t.teacher_id
        )
      )
  );
$$;

create or replace function public.can_read_learning_post(p_school uuid, p_post uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.school_learning_posts p
    join public.academic_years y on y.school_id = p.school_id and y.id = p.academic_year_id
    where p.school_id = p_school
      and p.id = p_post
      and (
        public.is_school_admin(p.school_id)
        or (
          y.is_current and (
            (
              p.class_id is not null
              and public.is_assigned_teacher(p.school_id, p.class_id)
              and (
                p.status = 'approved'
                or exists (
                  select 1 from public.school_staff t
                  where t.school_id = p.school_id
                    and t.id = p.author_staff_id
                    and t.user_id = auth.uid()
                    and t.is_active
                )
              )
            )
            or (
              p.status = 'approved'
              and p.class_id is null
              and public.current_user_school_id() = p.school_id
              and public.current_user_role() = 'teacher'
              and exists (
                select 1 from public.school_staff t
                where t.school_id = p.school_id
                  and t.user_id = auth.uid()
                  and t.staff_role = 'teacher'
                  and t.is_active
              )
            )
            or (
              not public.is_staff_only_pilot_mode()
              and p.status = 'approved'
              and exists (
                select 1 from public.get_my_family_children() c
                where c.school_id = p.school_id
                  and c.academic_year_id = p.academic_year_id
                  and (p.class_id is null or c.class_id = p.class_id)
              )
            )
          )
        )
      )
  );
$$;

-- Tighten RLS policies so family tables and family profile mutations are denied in pilot mode
drop policy if exists "User updates own display name" on public.user_profiles;
create policy "User updates own display name" on public.user_profiles
  for update to authenticated
  using (id = auth.uid() and status = 'active' and (not public.is_staff_only_pilot_mode() or role in ('school_admin', 'teacher')))
  with check (id = auth.uid() and status = 'active' and (not public.is_staff_only_pilot_mode() or role in ('school_admin', 'teacher')));

drop policy if exists "School admin manages pending and existing family metadata" on public.families;
create policy "School admin manages pending and existing family metadata" on public.families
  for all to authenticated
  using (not public.is_staff_only_pilot_mode() and public.is_school_admin(school_id))
  with check (not public.is_staff_only_pilot_mode() and public.is_school_admin(school_id));

drop policy if exists "School admin manages family guardians" on public.family_guardians;
create policy "School admin manages family guardians" on public.family_guardians
  for all to authenticated
  using (not public.is_staff_only_pilot_mode() and public.is_school_admin(school_id))
  with check (not public.is_staff_only_pilot_mode() and public.is_school_admin(school_id));

drop policy if exists "School admin manages family student links" on public.family_student_links;
create policy "School admin manages family student links" on public.family_student_links
  for all to authenticated
  using (not public.is_staff_only_pilot_mode() and public.is_school_admin(school_id))
  with check (not public.is_staff_only_pilot_mode() and public.is_school_admin(school_id));

drop policy if exists "School admin manages student guardian links" on public.student_guardian_links;
create policy "School admin manages student guardian links" on public.student_guardian_links
  for all to authenticated
  using (not public.is_staff_only_pilot_mode() and public.is_school_admin(school_id))
  with check (not public.is_staff_only_pilot_mode() and public.is_school_admin(school_id));

drop policy if exists "School admin reads and creates family invitations" on public.family_invitations;
create policy "School admin reads and creates family invitations" on public.family_invitations
  for all to authenticated
  using (not public.is_staff_only_pilot_mode() and public.is_school_admin(school_id))
  with check (not public.is_staff_only_pilot_mode() and public.is_school_admin(school_id));

drop policy if exists "School admin reads family devices" on public.family_devices;
create policy "School admin reads family devices" on public.family_devices
  for select to authenticated
  using (not public.is_staff_only_pilot_mode() and public.is_school_admin(school_id));

drop policy if exists learning_response_read on public.family_learning_responses;
create policy learning_response_read on public.family_learning_responses
  for select to authenticated
  using (
    not public.is_staff_only_pilot_mode()
    and public.can_read_learning_post(school_id, post_id)
    and (
      public.is_school_admin(school_id)
      or public.can_staff_operate_enrollment(school_id, enrollment_id)
      or (
        family_id = public.current_active_family_id()
        and exists (
          select 1 from public.get_my_family_children() c
          where c.school_id = family_learning_responses.school_id
            and c.enrollment_id = family_learning_responses.enrollment_id
        )
      )
    )
  );

-- Block direct RPC calls to family, family-invite, guardian, and family-messaging RPCs in pilot mode (42501)
create or replace function public.check_family_invitation(p_email text, p_token text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;

  if p_token is null or p_token !~ '^[0-9a-f]{64}$' or p_email is null or length(p_email) > 254 then
    return false;
  end if;

  return exists (
    select 1
    from public.family_invitations i
    join public.families f on f.school_id = i.school_id and f.id = i.family_id
    join public.family_student_links l on l.school_id = i.school_id and l.family_id = i.family_id and l.id = i.family_student_link_id
    join public.schools s on s.id = i.school_id
    join public.user_profiles u on u.school_id = i.school_id and u.id = i.invited_by
    join public.school_staff t on t.school_id = i.school_id and t.user_id = u.id
    where i.token_hash = encode(digest(convert_to(p_token, 'utf8'), 'sha256'), 'hex')
      and i.recipient_channel = 'email'
      and lower(i.recipient_email) = lower(btrim(p_email))
      and i.status = 'pending'
      and i.expires_at > now()
      and i.revoked_at is null
      and f.status = 'pending'
      and f.auth_user_id is null
      and l.status = 'pending'
      and s.status = 'active'
      and u.role = 'school_admin'
      and u.status = 'active'
      and t.staff_role = 'school_admin'
      and t.is_active
  );
end;
$$;

create or replace function public.redeem_family_invitation(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_user_email text;
  v_user_phone text;
  v_email_confirmed timestamptz;
  v_phone_confirmed timestamptz;
  v_token_hash text;
  v_inv_lookup record;
  v_inv public.family_invitations%rowtype;
  v_fam public.families%rowtype;
  v_link public.family_student_links%rowtype;
  v_school_status text;
  v_rows integer;
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;

  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_token is null or length(trim(p_token)) < 16 then
    raise exception 'Invalid invitation token format' using errcode = '22023';
  end if;

  v_token_hash := encode(digest(convert_to(p_token, 'utf8'), 'sha256'), 'hex');

  select u.email, u.phone, u.email_confirmed_at, u.phone_confirmed_at
    into v_user_email, v_user_phone, v_email_confirmed, v_phone_confirmed
  from auth.users u
  where u.id = v_uid;

  if not found then
    raise exception 'Authenticated user record not found' using errcode = '42501';
  end if;

  select fi.id, fi.school_id, fi.family_id, fi.family_student_link_id
    into v_inv_lookup
  from public.family_invitations fi
  where fi.token_hash = v_token_hash;

  if not found then
    raise exception 'Invalid invitation token' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.families f where f.auth_user_id = v_uid) then
    raise exception 'User is already linked to an existing family account' using errcode = '23505';
  end if;

  select *
    into v_fam
  from public.families f
  where f.id = v_inv_lookup.family_id
    and f.school_id = v_inv_lookup.school_id
  for update;

  if not found or v_fam.auth_user_id is not null or v_fam.status <> 'pending' then
    raise exception 'Family account is already bound or not eligible for activation' using errcode = 'P0005';
  end if;

  select *
    into v_link
  from public.family_student_links fsl
  where fsl.id = v_inv_lookup.family_student_link_id
    and fsl.school_id = v_inv_lookup.school_id
    and fsl.family_id = v_inv_lookup.family_id
  for update;

  if not found or v_link.status <> 'pending' then
    raise exception 'Intended family-student relationship is not pending' using errcode = 'P0006';
  end if;

  select *
    into v_inv
  from public.family_invitations fi
  where fi.id = v_inv_lookup.id
  for update;

  if not found or v_inv.status <> 'pending' or v_inv.revoked_at is not null or v_inv.accepted_at is not null then
    raise exception 'Invitation is no longer active' using errcode = 'P0003';
  end if;

  if v_inv.expires_at <= now() then
    raise exception 'Invitation has expired' using errcode = 'P0004';
  end if;

  select s.status into v_school_status
  from public.schools s
  where s.id = v_inv.school_id;

  if v_school_status is distinct from 'active' then
    raise exception 'School is not active' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.user_profiles up
    join public.school_staff ss
      on ss.school_id = up.school_id
     and ss.user_id = up.id
     and ss.staff_role = up.role
    where up.id = v_inv.invited_by
      and up.school_id = v_inv.school_id
      and up.role = 'school_admin'
      and up.status = 'active'
      and ss.staff_role = 'school_admin'
      and ss.is_active = true
  ) then
    raise exception 'Invitation issuer is no longer an active school administrator' using errcode = '42501';
  end if;

  if v_inv.recipient_channel = 'email' then
    if v_email_confirmed is null or lower(coalesce(v_user_email, '')) <> lower(v_inv.recipient_email) then
      raise exception 'Authenticated email does not match confirmed invitation recipient' using errcode = '42501';
    end if;
  elsif v_inv.recipient_channel = 'phone' then
    if v_phone_confirmed is null or coalesce(v_user_phone, '') <> v_inv.recipient_phone then
      raise exception 'Authenticated phone does not match confirmed invitation recipient' using errcode = '42501';
    end if;
  end if;

  insert into public.user_profiles (id, school_id, role, full_name, email, phone, status)
  values (v_uid, v_inv.school_id, 'family', v_fam.family_name, v_user_email, v_user_phone, 'active')
  on conflict (id) do nothing;

  if not exists (
    select 1 from public.user_profiles up
    where up.id = v_uid
      and up.school_id = v_inv.school_id
      and up.role = 'family'
      and up.status = 'active'
  ) then
    raise exception 'Conflicting user profile for this account' using errcode = '23505';
  end if;

  update public.families
     set auth_user_id = v_uid,
         status = 'active',
         activated_at = now(),
         updated_at = now()
   where id = v_fam.id
     and status = 'pending'
     and auth_user_id is null;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Failed to activate family account' using errcode = 'P0005';
  end if;

  update public.family_student_links
     set status = 'verified',
         verified_by = v_inv.invited_by,
         verified_at = now(),
         updated_at = now()
   where id = v_link.id
     and status = 'pending';
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Failed to verify family-student relationship' using errcode = 'P0006';
  end if;

  update public.family_invitations
     set status = 'accepted',
         accepted_at = now(),
         accepted_by_user_id = v_uid
   where id = v_inv.id
     and status = 'pending';
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Failed to mark invitation accepted' using errcode = 'P0003';
  end if;

  return jsonb_build_object(
    'school_id', v_inv.school_id,
    'family_id', v_inv.family_id,
    'family_student_link_id', v_link.id,
    'status', 'active'
  );
end;
$$;

create or replace function public.issue_family_invitation(p_school_id uuid, p_enrollment_id uuid, p_family_name text, p_email text, p_token_hash text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare f uuid; l uuid; i uuid; pupil uuid;
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  if not public.is_school_admin(p_school_id) or not public.can_staff_operate_enrollment(p_school_id, p_enrollment_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' or length(btrim(p_family_name)) not between 1 and 150 or length(btrim(p_email)) not between 5 and 254 or btrim(p_email) !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'Invalid invitation details' using errcode = '22023';
  end if;
  select student_id into strict pupil from public.student_enrollments where school_id = p_school_id and id = p_enrollment_id;
  insert into public.families(school_id, family_code, family_name, created_by)
  values(p_school_id, 'FAM-' || gen_random_uuid()::text, btrim(p_family_name), auth.uid()) returning id into f;
  insert into public.family_student_links(school_id, family_id, student_id) values(p_school_id, f, pupil) returning id into l;
  insert into public.family_invitations(school_id, family_id, family_student_link_id, recipient_channel, recipient_email, token_hash, expires_at, invited_by)
  values(p_school_id, f, l, 'email', lower(btrim(p_email)), p_token_hash, now() + interval '48 hours', auth.uid()) returning id into i;
  return i;
end;
$$;

create or replace function public.list_school_family_links(p_school_id uuid)
returns table(family_id uuid, family_name text, family_status text, link_id uuid, student_id uuid, pupil_name text, link_status text, invitation_id uuid, invitation_status text, expires_at timestamptz)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  return query
  select f.id, f.family_name, f.status, l.id, s.id, s.full_name, l.status, i.id, i.status, i.expires_at
  from public.families f
  join public.family_student_links l on l.school_id = f.school_id and l.family_id = f.id
  join public.students s on s.school_id = l.school_id and s.id = l.student_id
  left join lateral (
    select j.id, j.status, j.expires_at
    from public.family_invitations j
    where j.school_id = l.school_id and j.family_student_link_id = l.id
    order by j.created_at desc
    limit 1
  ) i on true
  where f.school_id = p_school_id and public.is_school_admin(p_school_id)
  order by f.family_name, s.full_name;
end;
$$;

create or replace function public.add_school_family_child(p_school_id uuid, p_family_id uuid, p_enrollment_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare pupil uuid; result uuid;
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  if not public.is_school_admin(p_school_id) or not public.can_staff_operate_enrollment(p_school_id, p_enrollment_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if not exists(select 1 from public.families where school_id = p_school_id and id = p_family_id and status = 'active') then
    raise exception 'Family not active' using errcode = '22023';
  end if;
  select student_id into strict pupil from public.student_enrollments where school_id = p_school_id and id = p_enrollment_id;
  insert into public.family_student_links(school_id, family_id, student_id) values(p_school_id, p_family_id, pupil) returning id into result;
  return result;
end;
$$;

create or replace function public.reissue_family_invitation(p_school_id uuid, p_link_id uuid, p_token_hash text, p_email text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare fam uuid; inv uuid;
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  if not public.is_school_admin(p_school_id) then raise exception 'Access denied' using errcode = '42501'; end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' or length(btrim(p_email)) not between 5 and 254 or btrim(p_email) !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'Invalid invitation' using errcode = '22023';
  end if;
  select family_id into fam from public.family_student_links where id = p_link_id and school_id = p_school_id and status = 'pending';
  if not found then raise exception 'Pending relationship not found' using errcode = '22023'; end if;
  perform 1 from public.families where id = fam and school_id = p_school_id and status = 'pending' for update;
  if not found then raise exception 'Pending family not found' using errcode = '22023'; end if;
  perform 1 from public.family_student_links where id = p_link_id and school_id = p_school_id and family_id = fam and status = 'pending' for update;
  if not found then raise exception 'Relationship not pending' using errcode = '22023'; end if;
  update public.family_invitations set status = 'revoked', revoked_at = now(), revoked_by = auth.uid() where school_id = p_school_id and family_id = fam and status = 'pending';
  insert into public.family_invitations(school_id, family_id, family_student_link_id, recipient_channel, recipient_email, token_hash, expires_at, invited_by)
  values(p_school_id, fam, p_link_id, 'email', lower(btrim(p_email)), p_token_hash, now() + interval '48 hours', auth.uid()) returning id into inv;
  return inv;
end;
$$;

create or replace function public.admin_set_family_status(p_family_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_fam public.families%rowtype; v_rows integer;
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  if p_status not in ('active', 'suspended', 'archived') then raise exception 'Invalid target family status' using errcode = '22023'; end if;
  select * into v_fam from public.families where id = p_family_id for update;
  if not found then raise exception 'Family not found' using errcode = 'P0002'; end if;
  if not public.is_school_admin(v_fam.school_id) then raise exception 'MFA-verified school administrator required' using errcode = '42501'; end if;
  if v_fam.status = 'archived' then raise exception 'Archived families cannot be reactivated or modified' using errcode = 'P0005'; end if;
  if v_fam.status = 'pending' and p_status = 'active' then raise exception 'Pending families must be activated through invitation redemption' using errcode = 'P0005'; end if;
  if v_fam.status = 'pending' and p_status = 'suspended' then raise exception 'Pending families cannot be suspended; archive instead' using errcode = 'P0005'; end if;
  if v_fam.auth_user_id is null and p_status = 'active' then raise exception 'Cannot activate a family without a bound auth_user_id' using errcode = 'P0005'; end if;
  update public.families set status = p_status, updated_at = now() where id = p_family_id;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then raise exception 'Failed to update family status' using errcode = 'P0005'; end if;
end;
$$;

create or replace function public.admin_verify_family_student_link(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_uid uuid := auth.uid(); v_link public.family_student_links%rowtype; v_fam public.families%rowtype; v_rows integer;
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  select * into v_link from public.family_student_links where id = p_link_id;
  if not found then raise exception 'Family-student link not found' using errcode = 'P0002'; end if;
  if not public.is_school_admin(v_link.school_id) then raise exception 'MFA-verified school administrator required' using errcode = '42501'; end if;
  select * into v_fam from public.families where id = v_link.family_id for update;
  select * into v_link from public.family_student_links where id = p_link_id for update;
  if v_fam.status <> 'active' then raise exception 'Family must be active before directly verifying additional student links' using errcode = 'P0005'; end if;
  if v_link.status <> 'pending' then raise exception 'Only pending family-student links can be verified' using errcode = 'P0006'; end if;
  update public.family_student_links set status = 'verified', verified_by = v_uid, verified_at = now(), updated_at = now() where id = p_link_id and status = 'pending';
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then raise exception 'Failed to verify family-student link' using errcode = 'P0006'; end if;
end;
$$;

create or replace function public.admin_revoke_family_student_link(p_link_id uuid, p_reason text default 'Admin revoked')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_uid uuid := auth.uid(); v_link public.family_student_links%rowtype; v_rows integer;
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  select * into v_link from public.family_student_links where id = p_link_id;
  if not found then raise exception 'Family-student link not found' using errcode = 'P0002'; end if;
  if not public.is_school_admin(v_link.school_id) then raise exception 'MFA-verified school administrator required' using errcode = '42501'; end if;
  perform 1 from public.families where id = v_link.family_id for update;
  select * into v_link from public.family_student_links where id = p_link_id for update;
  if v_link.status = 'revoked' then raise exception 'Family-student link is already revoked' using errcode = 'P0006'; end if;
  update public.family_student_links set status = 'revoked', revoked_by = v_uid, revoked_at = now(), revocation_reason = coalesce(nullif(trim(p_reason), ''), 'Admin revoked'), updated_at = now() where id = p_link_id and status in ('pending', 'verified');
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then raise exception 'Failed to revoke family-student link' using errcode = 'P0006'; end if;
end;
$$;

create or replace function public.admin_revoke_family_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_uid uuid := auth.uid(); v_inv public.family_invitations%rowtype; v_rows integer;
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  select * into v_inv from public.family_invitations where id = p_invitation_id;
  if not found then raise exception 'Invitation not found' using errcode = 'P0002'; end if;
  if not public.is_school_admin(v_inv.school_id) then raise exception 'MFA-verified school administrator required' using errcode = '42501'; end if;
  perform 1 from public.families where id = v_inv.family_id for update;
  select * into v_inv from public.family_invitations where id = p_invitation_id for update;
  if v_inv.status <> 'pending' then raise exception 'Only pending invitations can be revoked' using errcode = 'P0003'; end if;
  update public.family_invitations set status = 'revoked', revoked_by = v_uid, revoked_at = now() where id = p_invitation_id and status = 'pending';
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then raise exception 'Failed to revoke invitation' using errcode = 'P0003'; end if;
end;
$$;

create or replace function public.clear_family_device_push_token(p_device_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_uid uuid := auth.uid(); v_rows integer;
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  update public.family_devices set push_token = null where id = p_device_id and auth_user_id = v_uid and revoked_at is null;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then raise exception 'Active device not found for user' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public.revoke_family_device(p_device_id uuid, p_reason text default 'User revoked')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_uid uuid := auth.uid(); v_device public.family_devices%rowtype; v_rows integer;
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  select * into v_device from public.family_devices where id = p_device_id for update;
  if not found then raise exception 'Device not found' using errcode = 'P0002'; end if;
  if not (public.is_school_admin(v_device.school_id) or v_device.auth_user_id = v_uid) then raise exception 'Not authorized to revoke this device' using errcode = '42501'; end if;
  update public.family_devices set revoked_at = now(), revoked_by = v_uid, revoked_reason = coalesce(nullif(trim(p_reason), ''), 'Revoked'), push_token = null where id = p_device_id and revoked_at is null;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then raise exception 'Device was already revoked' using errcode = 'P0003'; end if;
end;
$$;

create or replace function public.get_admin_student_guardian_links(
  p_school_id uuid,
  p_student_id uuid default null
)
returns table (
  id uuid,
  school_id uuid,
  student_id uuid,
  family_id uuid,
  guardian_id uuid,
  contact_role text,
  notes text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Guardian and family portal access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  if not public.is_school_admin(p_school_id) then
    raise exception 'School administrator AAL2 access required' using errcode = '42501';
  end if;
  return query
  select sgl.id, sgl.school_id, sgl.student_id, sgl.family_id, sgl.guardian_id, sgl.contact_role, sgl.notes, sgl.created_at
  from public.student_guardian_links sgl
  where sgl.school_id = p_school_id
    and (p_student_id is null or sgl.student_id = p_student_id)
  order by sgl.created_at asc;
end;
$$;

create or replace function public.get_teacher_student_contacts(
  p_school_id uuid,
  p_student_id uuid
)
returns table (
  guardian_id uuid,
  full_name text,
  relationship text,
  phone text,
  contact_role text,
  is_primary_contact boolean
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Guardian and family portal access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  return query
  select distinct
    fg.id as guardian_id,
    fg.full_name,
    fg.relationship,
    fg.phone,
    coalesce(sgl.contact_role, case when fg.is_primary_contact then 'primary' else 'other' end) as contact_role,
    fg.is_primary_contact
  from public.family_student_links fsl
  join public.families f
    on f.school_id = fsl.school_id and f.id = fsl.family_id and f.status = 'active'
  join public.family_guardians fg
    on fg.school_id = fsl.school_id and fg.family_id = fsl.family_id
  left join public.student_guardian_links sgl
    on sgl.school_id = fg.school_id and sgl.student_id = fsl.student_id and sgl.family_id = fg.family_id and sgl.guardian_id = fg.id
  where fsl.school_id = p_school_id
    and fsl.student_id = p_student_id
    and fsl.status = 'verified'
    and public.is_teacher_for_student(p_school_id, p_student_id)
    and not exists (
      select 1 from public.student_guardian_links sgl_r
      where sgl_r.school_id = fg.school_id and sgl_r.student_id = fsl.student_id and sgl_r.guardian_id = fg.id and sgl_r.contact_role = 'custody_restricted'
    )
    and (
      fg.is_primary_contact = true
      or sgl.contact_role in ('primary', 'emergency', 'pickup')
    );
end;
$$;

create or replace function public.get_my_family_children()
returns table(student_id uuid, enrollment_id uuid, school_id uuid, academic_year_id uuid, class_id uuid, class_name text, pupil_name text, roll_number text)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  return query
  select s.id, e.id, e.school_id, e.academic_year_id, e.class_id, c.name, s.full_name, e.roll_number
  from public.student_enrollments e
  join public.students s on s.school_id = e.school_id and s.id = e.student_id
  join public.classes c on c.school_id = e.school_id and c.id = e.class_id
  join public.academic_years y on y.school_id = e.school_id and y.id = e.academic_year_id
  where public.current_active_family_id() is not null
    and public.is_verified_family_for_student(s.school_id, s.id)
    and y.is_current and s.status = 'active' and e.status = 'active'
    and e.enrolled_at <= (now() at time zone 'Asia/Kolkata')::date
    and (e.ended_at is null or e.ended_at >= (now() at time zone 'Asia/Kolkata')::date)
  order by s.full_name, e.id;
end;
$$;

create or replace function public.get_my_family_enrollment_history()
returns table (
  enrollment_id uuid,
  student_id uuid,
  school_id uuid,
  academic_year_id uuid,
  academic_year_name text,
  is_current_year boolean,
  class_id uuid,
  class_name text,
  roll_number text,
  status text,
  enrolled_at date,
  ended_at date,
  pupil_name text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  return query
  select e.id, s.id, e.school_id, e.academic_year_id, y.name, y.is_current, e.class_id, c.name, e.roll_number, e.status, e.enrolled_at, e.ended_at, s.full_name
  from public.student_enrollments e
  join public.students s on s.school_id = e.school_id and s.id = e.student_id
  join public.classes c on c.school_id = e.school_id and c.id = e.class_id
  join public.academic_years y on y.school_id = e.school_id and y.id = e.academic_year_id
  where public.current_active_family_id() is not null
    and public.is_verified_family_for_student(s.school_id, s.id)
    and s.status in ('active', 'graduated')
    and e.status in ('active', 'transferred', 'promoted', 'completed')
  order by e.enrolled_at desc, e.created_at desc, e.id;
end;
$$;

create or replace function public.get_my_child_attendance(p_enrollment_id uuid)
returns table(attendance_date date, status text)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  return query
  select a.attendance_date, a.status
  from public.pupil_attendance a
  join public.student_enrollments e on e.school_id = a.school_id and e.id = a.enrollment_id
  join public.students s on s.school_id = e.school_id and s.id = e.student_id
  where a.enrollment_id = p_enrollment_id
    and public.current_active_family_id() is not null
    and public.is_verified_family_for_student(e.school_id, e.student_id)
    and s.status in ('active', 'graduated')
    and e.status in ('active', 'transferred', 'promoted', 'completed')
  order by a.attendance_date desc
  limit 366;
end;
$$;

create or replace function public.get_my_child_fees(p_enrollment_id uuid)
returns table(id uuid, label text, due_date date, amount_paise integer, paid_paise bigint)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  return query
  select f.id, f.label, f.due_date, f.amount_paise, coalesce(sum(p.amount_paise), 0)
  from public.fee_charges f
  join public.student_enrollments e on e.school_id = f.school_id and e.id = f.enrollment_id
  join public.students s on s.school_id = e.school_id and s.id = e.student_id
  left join public.fee_payments p on p.school_id = f.school_id and p.charge_id = f.id
  where f.enrollment_id = p_enrollment_id
    and public.current_active_family_id() is not null
    and public.is_verified_family_for_student(e.school_id, e.student_id)
    and s.status in ('active', 'graduated')
    and e.status in ('active', 'transferred', 'promoted', 'completed')
  group by f.id
  order by f.due_date, f.id;
end;
$$;

create or replace function public.get_my_child_transport(p_enrollment_id uuid)
returns table(route_name text, vehicle text, driver_name text, driver_phone text, stop_name text, pickup_time time, dropoff_time time, trip_status text, notice text, boarding_status text)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  return query
  select r.name, r.vehicle, r.driver_name, r.driver_phone, a.stop_name, a.pickup_time, a.dropoff_time,
    case when (r.updated_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date then r.trip_status else 'scheduled' end,
    r.notice, coalesce(b.status, 'not_marked')
  from public.transport_assignments a
  join public.get_my_family_children() c on c.school_id = a.school_id and c.enrollment_id = a.enrollment_id
  join public.transport_routes r on r.school_id = a.school_id and r.id = a.route_id
  left join public.transport_boarding b on b.school_id = a.school_id and b.enrollment_id = a.enrollment_id and b.trip_date = (now() at time zone 'Asia/Kolkata')::date
  where a.enrollment_id = p_enrollment_id;
end;
$$;

create or replace function public.get_my_child_progress(p_enrollment_id uuid)
returns table(id uuid, subject text, assessment text, assessment_date date, score numeric, max_score numeric)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  return query
  select a.id, a.subject, a.assessment, a.assessment_date, a.score, a.max_score
  from public.assessment_results a
  join public.student_enrollments e on e.school_id = a.school_id and e.id = a.enrollment_id
  join public.students s on s.school_id = e.school_id and s.id = e.student_id
  where a.enrollment_id = p_enrollment_id
    and public.current_active_family_id() is not null
    and public.is_verified_family_for_student(e.school_id, e.student_id)
    and s.status in ('active', 'graduated')
    and e.status in ('active', 'transferred', 'promoted', 'completed')
  order by a.assessment_date desc, a.id
  limit 500;
end;
$$;

create or replace function public.set_family_learning_response(p_post_id uuid, p_enrollment_id uuid, p_response text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare p public.school_learning_posts%rowtype; fam uuid; c record;
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  fam := public.current_active_family_id();
  if fam is null then raise exception 'Access denied' using errcode = '42501'; end if;
  select * into c from public.get_my_family_children() where enrollment_id = p_enrollment_id;
  if not found then raise exception 'Access denied' using errcode = '42501'; end if;
  select * into p from public.school_learning_posts where id = p_post_id and school_id = c.school_id and academic_year_id = c.academic_year_id and (class_id is null or class_id = c.class_id) and status = 'approved';
  if not found then raise exception 'Access denied' using errcode = '42501'; end if;
  if not ((p.kind = 'homework' and p_response in ('done', 'not_done')) or (p.kind in ('event', 'activity') and p_response in ('attending', 'not_attending')) or (p.kind in ('notice', 'material', 'lesson_recap') and p_response = 'read')) then
    raise exception 'Invalid response' using errcode = '22023';
  end if;
  insert into public.family_learning_responses(school_id, post_id, enrollment_id, family_id, response)
  values(c.school_id, p_post_id, p_enrollment_id, fam, p_response)
  on conflict(school_id, post_id, enrollment_id, family_id) do update set response = excluded.response, updated_at = clock_timestamp();
  return true;
end;
$$;

create or replace function public.get_my_child_learning_posts(p_enrollment_id uuid)
returns table(id uuid, school_id uuid, kind text, title text, body text, due_date date, event_location text, created_at timestamptz, response text)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family access is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  return query
  select p.id, p.school_id, p.kind, p.title, p.body, p.due_date, p.event_location, p.created_at, r.response
  from public.get_my_family_children() c
  join public.school_learning_posts p on p.school_id = c.school_id and p.academic_year_id = c.academic_year_id and (p.class_id is null or p.class_id = c.class_id)
  left join public.family_learning_responses r on r.school_id = p.school_id and r.post_id = p.id and r.enrollment_id = c.enrollment_id and r.family_id = public.current_active_family_id()
  where c.enrollment_id = p_enrollment_id and p.status = 'approved'
  order by p.created_at desc, p.id
  limit 500;
end;
$$;

create or replace function public.get_family_message_contacts(p_enrollment_id uuid)
returns table(teacher_id uuid, teacher_name text, school_id uuid, family_id uuid)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family messaging is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  return query
  select t.id, t.full_name, c.school_id, public.current_active_family_id()
  from public.get_my_family_children() c
  join public.school_staff t on t.school_id = c.school_id
  join public.user_profiles p on p.school_id = t.school_id and p.id = t.user_id
  where c.enrollment_id = p_enrollment_id and t.staff_role = 'teacher' and t.is_active and p.role = 'teacher' and p.status = 'active'
  order by t.full_name, t.id;
end;
$$;

create or replace function public.get_teacher_message_contacts()
returns table(enrollment_id uuid, family_id uuid, teacher_id uuid, school_id uuid, pupil_name text, family_name text, class_name text)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family messaging is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  return query
  select e.id, f.id, t.id, e.school_id, s.full_name, f.family_name, c.name
  from public.school_staff t
  join public.teacher_class_assignments a on a.school_id = t.school_id and a.staff_id = t.id
  join public.student_enrollments e on e.school_id = a.school_id and e.class_id = a.class_id
  join public.students s on s.school_id = e.school_id and s.id = e.student_id
  join public.classes c on c.school_id = e.school_id and c.id = e.class_id
  join public.family_student_links l on l.school_id = e.school_id and l.student_id = e.student_id
  join public.families f on f.school_id = l.school_id and f.id = l.family_id
  where t.user_id = auth.uid()
    and public.is_assigned_teacher(e.school_id, e.class_id)
    and public.family_teacher_relationship_valid(e.school_id, e.id, f.id, t.id)
  order by c.name, s.full_name, f.family_name;
end;
$$;

create or replace function public.open_family_teacher_thread(p_school_id uuid, p_enrollment_id uuid, p_family_id uuid, p_teacher_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare origin text; result uuid; c uuid;
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family messaging is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  if not public.family_teacher_relationship_valid(p_school_id, p_enrollment_id, p_family_id, p_teacher_id) then raise exception 'Access denied' using errcode = '42501'; end if;
  select class_id into c from public.student_enrollments where school_id = p_school_id and id = p_enrollment_id;
  if public.current_active_family_id() = p_family_id then origin := 'family';
  elsif public.is_assigned_teacher(p_school_id, c) and exists(select 1 from public.school_staff where school_id = p_school_id and id = p_teacher_id and user_id = auth.uid()) then origin := 'teacher';
  else raise exception 'Access denied' using errcode = '42501'; end if;
  insert into public.family_teacher_threads(school_id, enrollment_id, family_id, teacher_id, opened_by)
  values(p_school_id, p_enrollment_id, p_family_id, p_teacher_id, origin)
  on conflict(school_id, enrollment_id, family_id, teacher_id) do update set opened_by = case when excluded.opened_by = 'family' then 'family' else family_teacher_threads.opened_by end
  returning id into result;
  return result;
end;
$$;

create or replace function public.list_my_conversations()
returns table(id uuid, school_id uuid, enrollment_id uuid, pupil_name text, counterpart text, last_message_at timestamptz)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family messaging is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  return query
  select t.id, t.school_id, t.enrollment_id, s.full_name,
    case when f.auth_user_id = auth.uid() then ss.full_name else f.family_name end,
    t.last_message_at
  from public.family_teacher_threads t
  join public.families f on f.school_id = t.school_id and f.id = t.family_id
  join public.school_staff ss on ss.school_id = t.school_id and ss.id = t.teacher_id
  join public.student_enrollments e on e.school_id = t.school_id and e.id = t.enrollment_id
  join public.students s on s.school_id = e.school_id and s.id = e.student_id
  where public.can_access_family_teacher_thread(t.school_id, t.id)
  order by t.last_message_at desc, t.id
  limit 500;
end;
$$;

create or replace function public.send_family_teacher_message(p_school_id uuid, p_thread_id uuid, p_body text, p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare sender text; result uuid; old public.family_teacher_messages%rowtype;
begin
  if public.is_staff_only_pilot_mode() then
    raise exception 'Family messaging is disabled in two-role staff pilot mode' using errcode = '42501';
  end if;
  if not public.can_access_family_teacher_thread(p_school_id, p_thread_id) then raise exception 'Access denied' using errcode = '42501'; end if;
  perform 1 from public.user_profiles where school_id = p_school_id and id = auth.uid() for update;
  select * into old from public.family_teacher_messages where school_id = p_school_id and sender_user_id = auth.uid() and request_id = p_request_id;
  if found then
    if old.thread_id = p_thread_id and old.body = btrim(p_body) then return old.id; end if;
    raise exception 'Request id already used' using errcode = '22023';
  end if;
  if (select count(*) from public.family_teacher_messages where school_id = p_school_id and sender_user_id = auth.uid() and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Message rate limit' using errcode = '22023';
  end if;
  if not public.can_access_family_teacher_thread(p_school_id, p_thread_id) then raise exception 'Access denied' using errcode = '42501'; end if;
  select case when f.auth_user_id = auth.uid() then 'family' else 'teacher' end into sender
  from public.family_teacher_threads t join public.families f on f.school_id = t.school_id and f.id = t.family_id
  where t.id = p_thread_id and t.school_id = p_school_id;
  insert into public.family_teacher_messages(school_id, thread_id, sender_user_id, sender_role, body, request_id)
  values(p_school_id, p_thread_id, auth.uid(), sender, btrim(p_body), p_request_id) returning id into result;
  update public.family_teacher_threads set last_message_at = clock_timestamp() where id = p_thread_id and school_id = p_school_id;
  return result;
end;
$$;

commit;
