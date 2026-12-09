-- ============================================================================
-- CLASSIO Migration 202612090003: Two-Role Staff Pilot Hardening
-- ============================================================================
-- Covers:
--   1. Verified staff invitations (SHA-256 token hashes, confirmed-email check,
--      pre-auth boolean check, atomic redemption into user_profiles + school_staff).
--   2. Atomic full-register attendance with optimistic version checks,
--      retained server-side drafts, and append-only correction history.
--   3. Preserved learning/recap revisions, audit review decisions, and
--      full-payload idempotency comparison on recap retries.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 1. Verified Staff Invitations
-- ----------------------------------------------------------------------------
create table if not exists public.staff_invitations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  staff_id uuid not null,
  staff_role text not null check (staff_role in ('teacher', 'school_admin')),
  recipient_email text not null check (length(btrim(recipient_email)) between 5 and 254),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  invited_by uuid not null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by_user_id uuid references auth.users(id) on delete restrict,
  revoked_by uuid,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > created_at),
  foreign key (school_id, staff_id) references public.school_staff(school_id, id) on delete cascade,
  foreign key (school_id, invited_by) references public.user_profiles(school_id, id) on delete restrict,
  foreign key (school_id, revoked_by) references public.user_profiles(school_id, id) on delete restrict
);

create unique index if not exists idx_staff_invitations_one_pending
  on public.staff_invitations (school_id, staff_id)
  where status = 'pending';

create index if not exists idx_staff_invitations_school_status
  on public.staff_invitations (school_id, status, created_at desc);

alter table public.staff_invitations enable row level security;
revoke all on public.staff_invitations from public, anon, authenticated;
grant select on public.staff_invitations to authenticated;

create policy staff_invitations_admin_read on public.staff_invitations
  for select to authenticated
  using (public.is_school_admin(school_id));

create or replace function public.admin_issue_staff_invitation(
  p_school_id uuid,
  p_staff_id uuid,
  p_token_hash text,
  p_expires_hours integer default 72
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_staff public.school_staff%rowtype;
  v_inv_id uuid;
begin
  if not public.is_school_admin(p_school_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$'
     or p_expires_hours is null or p_expires_hours not between 1 and 336 then
    raise exception 'Invalid staff invitation parameters' using errcode = '22023';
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

  if not v_staff.is_active then
    raise exception 'Cannot invite an inactive staff record' using errcode = 'P0005';
  end if;

  if v_staff.user_id is not null then
    raise exception 'Staff account is already linked to an active Auth login' using errcode = 'P0005';
  end if;

  update public.staff_invitations
     set status = 'revoked',
         revoked_at = now(),
         revoked_by = auth.uid()
   where school_id = p_school_id
     and staff_id = p_staff_id
     and status = 'pending';

  insert into public.staff_invitations (
    school_id,
    staff_id,
    staff_role,
    recipient_email,
    token_hash,
    status,
    invited_by,
    expires_at
  )
  values (
    p_school_id,
    v_staff.id,
    v_staff.staff_role,
    lower(btrim(v_staff.email)),
    p_token_hash,
    'pending',
    auth.uid(),
    now() + make_interval(hours => p_expires_hours)
  )
  returning id into v_inv_id;

  return v_inv_id;
end;
$$;

create or replace function public.admin_revoke_staff_invitation(
  p_school_id uuid,
  p_invitation_id uuid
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

  update public.staff_invitations
     set status = 'revoked',
         revoked_at = now(),
         revoked_by = auth.uid()
   where school_id = p_school_id
     and id = p_invitation_id
     and status = 'pending';

  return found;
end;
$$;

create or replace function public.check_staff_invitation(
  p_email text,
  p_token text
)
returns boolean
language sql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
  select case
    when p_token is null or p_token !~ '^[0-9a-f]{64}$' or p_email is null or length(btrim(p_email)) > 254 then false
    else exists (
      select 1
      from public.staff_invitations si
      join public.school_staff ss on ss.school_id = si.school_id and ss.id = si.staff_id
      join public.schools s on s.id = si.school_id
      join public.user_profiles up on up.school_id = si.school_id and up.id = si.invited_by
      join public.school_staff iss on iss.school_id = si.school_id and iss.user_id = up.id and iss.staff_role = up.role
      where si.token_hash = encode(digest(convert_to(p_token, 'utf8'), 'sha256'), 'hex')
        and lower(si.recipient_email) = lower(btrim(p_email))
        and si.status = 'pending'
        and si.expires_at > now()
        and si.revoked_at is null
        and ss.is_active = true
        and ss.user_id is null
        and s.status = 'active'
        and up.role = 'school_admin'
        and up.status = 'active'
        and iss.staff_role = 'school_admin'
        and iss.is_active = true
    )
  end;
$$;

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
  v_staff public.school_staff%rowtype;
  v_inv public.staff_invitations%rowtype;
  v_profile public.user_profiles%rowtype;
  v_school_status text;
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

  update public.staff_invitations
     set status = 'accepted',
         accepted_at = now(),
         accepted_by_user_id = v_uid
   where id = v_inv.id
     and status = 'pending';

  return jsonb_build_object(
    'school_id', v_inv.school_id,
    'staff_id', v_staff.id,
    'staff_role', v_staff.staff_role,
    'status', 'active'
  );
end;
$$;

revoke all on function public.admin_issue_staff_invitation(uuid, uuid, text, integer) from public, anon;
revoke all on function public.admin_revoke_staff_invitation(uuid, uuid) from public, anon;
revoke all on function public.check_staff_invitation(text, text) from public, anon, authenticated;
revoke all on function public.redeem_staff_invitation(text) from public, anon;

grant execute on function public.admin_issue_staff_invitation(uuid, uuid, text, integer) to authenticated;
grant execute on function public.admin_revoke_staff_invitation(uuid, uuid) to authenticated;
grant execute on function public.check_staff_invitation(text, text) to anon, authenticated;
grant execute on function public.redeem_staff_invitation(text) to authenticated;

-- ----------------------------------------------------------------------------
-- 2. Atomic Full-Register Attendance, Retained Drafts & Correction History
-- ----------------------------------------------------------------------------
create table if not exists public.class_attendance_registers (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  class_id uuid not null,
  attendance_date date not null,
  version integer not null default 0 check (version >= 0),
  last_saved_by uuid,
  last_saved_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (school_id, class_id, attendance_date),
  foreign key (school_id, academic_year_id, class_id)
    references public.classes(school_id, academic_year_id, id) on delete restrict,
  foreign key (school_id, last_saved_by)
    references public.user_profiles(school_id, id) on delete restrict
);

create table if not exists public.attendance_drafts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  class_id uuid not null,
  attendance_date date not null,
  staff_id uuid not null,
  marks jsonb not null default '[]'::jsonb,
  base_version integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (school_id, class_id, attendance_date, staff_id),
  foreign key (school_id, academic_year_id, class_id)
    references public.classes(school_id, academic_year_id, id) on delete cascade,
  foreign key (school_id, staff_id)
    references public.school_staff(school_id, id) on delete cascade
);

create table if not exists public.attendance_corrections (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  enrollment_id uuid not null,
  class_id uuid not null,
  attendance_date date not null,
  previous_status text check (previous_status is null or previous_status in ('present', 'absent', 'not_marked')),
  new_status text not null check (new_status in ('present', 'absent', 'not_marked')),
  reason text not null default '' check (length(reason) <= 300),
  changed_by uuid not null,
  register_version integer not null default 1,
  created_at timestamptz not null default now(),
  foreign key (school_id, enrollment_id) references public.student_enrollments(school_id, id) on delete restrict,
  foreign key (school_id, changed_by) references public.user_profiles(school_id, id) on delete restrict
);

create index if not exists idx_attendance_corrections_class_date
  on public.attendance_corrections (school_id, class_id, attendance_date, created_at desc);

create table if not exists public.class_attendance_register_submissions (
  school_id uuid not null references public.schools(id) on delete restrict,
  request_id uuid not null,
  class_id uuid not null,
  attendance_date date not null,
  payload_hash text not null,
  result_version integer not null,
  saved_count integer not null,
  correction_count integer not null,
  created_at timestamptz not null default now(),
  primary key (school_id, request_id)
);

alter table public.class_attendance_registers enable row level security;
alter table public.attendance_drafts enable row level security;
alter table public.attendance_corrections enable row level security;
alter table public.class_attendance_register_submissions enable row level security;

revoke all on public.class_attendance_registers, public.attendance_drafts, public.attendance_corrections, public.class_attendance_register_submissions from public, anon, authenticated;
grant select on public.class_attendance_registers, public.attendance_drafts, public.attendance_corrections to authenticated;

create policy register_staff_read on public.class_attendance_registers
  for select to authenticated
  using (
    public.is_school_admin(school_id)
    or (
      public.is_assigned_teacher(school_id, class_id)
      and attendance_date = (now() at time zone 'Asia/Kolkata')::date
      and exists (
        select 1 from public.academic_years y
        where y.school_id = class_attendance_registers.school_id
          and y.id = class_attendance_registers.academic_year_id
          and y.is_current
      )
    )
  );

create policy attendance_draft_own_read on public.attendance_drafts
  for select to authenticated
  using (
    (public.is_school_admin(school_id) or public.is_assigned_teacher(school_id, class_id))
    and exists (
      select 1 from public.school_staff ss
      where ss.school_id = attendance_drafts.school_id
        and ss.id = attendance_drafts.staff_id
        and ss.user_id = auth.uid()
        and ss.is_active
    )
  );

create policy attendance_corrections_staff_read on public.attendance_corrections
  for select to authenticated
  using (
    public.is_school_admin(school_id)
    or (
      public.is_assigned_teacher(school_id, class_id)
      and attendance_date = (now() at time zone 'Asia/Kolkata')::date
      and exists (
        select 1
        from public.student_enrollments e
        join public.academic_years y on y.school_id = e.school_id and y.id = e.academic_year_id
        where e.school_id = attendance_corrections.school_id
          and e.id = attendance_corrections.enrollment_id
          and e.status = 'active'
          and y.is_current
      )
    )
  );

create or replace function public.save_class_attendance_draft(
  p_school_id uuid,
  p_class_id uuid,
  p_attendance_date date,
  p_base_version integer,
  p_marks jsonb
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
    coalesce(p_base_version, 0),
    clock_timestamp()
  )
  on conflict (school_id, class_id, attendance_date, staff_id) do update
    set marks = excluded.marks,
        base_version = excluded.base_version,
        updated_at = clock_timestamp()
  returning updated_at into v_updated_at;

  return v_updated_at;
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

  -- Canonicalize payload for full comparison on idempotent retry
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

  -- Validate entries: all statuses valid, no duplicates, exact match to current active class roster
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

  -- Reject any pupil not belonging to this exact active school/class roster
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
    'draft', v_draft,
    'marks', v_marks,
    'corrections', v_corrections
  );
end;
$$;

-- Keep legacy single-pupil RPC consistent with versioned registers & corrections
create or replace function public.record_pupil_attendance(p_school_id uuid, p_enrollment_id uuid, p_status text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  e public.student_enrollments%rowtype;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  v_prev text;
  v_ver integer;
begin
  if p_status is null or p_status not in ('present', 'absent', 'not_marked') then
    raise exception 'Invalid attendance status' using errcode = '22023';
  end if;
  select * into e from public.student_enrollments where school_id = p_school_id and id = p_enrollment_id;
  if not found or not (public.is_school_admin(p_school_id) or public.is_assigned_teacher(p_school_id, e.class_id)) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if e.status <> 'active' or e.enrolled_at > today or (e.ended_at is not null and e.ended_at < today)
     or not exists(select 1 from public.academic_years y where y.school_id = e.school_id and y.id = e.academic_year_id and y.is_current)
     or not exists(select 1 from public.students s where s.school_id = e.school_id and s.id = e.student_id and s.status = 'active') then
    raise exception 'Pupil is not currently enrolled' using errcode = '22023';
  end if;

  insert into public.class_attendance_registers (school_id, academic_year_id, class_id, attendance_date, version)
  values (p_school_id, e.academic_year_id, e.class_id, today, 0)
  on conflict (school_id, class_id, attendance_date) do nothing;

  update public.class_attendance_registers
     set version = version + 1,
         last_saved_by = auth.uid(),
         last_saved_at = clock_timestamp(),
         updated_at = clock_timestamp()
   where school_id = p_school_id
     and class_id = e.class_id
     and attendance_date = today
  returning version into v_ver;

  select pa.status into v_prev
  from public.pupil_attendance pa
  where pa.school_id = p_school_id and pa.enrollment_id = p_enrollment_id and pa.attendance_date = today;
  if not found then v_prev := null; end if;

  insert into public.pupil_attendance(school_id, enrollment_id, attendance_date, status, recorded_by)
  values(p_school_id, p_enrollment_id, today, p_status, auth.uid())
  on conflict(school_id, enrollment_id, attendance_date) do update
    set status = excluded.status, recorded_by = excluded.recorded_by, updated_at = now();

  if v_prev is distinct from p_status then
    insert into public.attendance_corrections (
      school_id, enrollment_id, class_id, attendance_date, previous_status, new_status, reason, changed_by, register_version
    )
    values (p_school_id, p_enrollment_id, e.class_id, today, v_prev, p_status, '', auth.uid(), v_ver);
  end if;

  return true;
end;
$$;

revoke all on function public.save_class_attendance_draft(uuid, uuid, date, integer, jsonb) from public, anon;
revoke all on function public.save_class_attendance_register(uuid, uuid, date, integer, jsonb, uuid, text) from public, anon;
revoke all on function public.get_class_attendance_state(uuid, uuid, date) from public, anon;

grant execute on function public.save_class_attendance_draft(uuid, uuid, date, integer, jsonb) to authenticated;
grant execute on function public.save_class_attendance_register(uuid, uuid, date, integer, jsonb, uuid, text) to authenticated;
grant execute on function public.get_class_attendance_state(uuid, uuid, date) to authenticated;

-- ----------------------------------------------------------------------------
-- 3. Recap Revisions, Review Audit Decisions & Full-Payload Retry
-- ----------------------------------------------------------------------------
create table if not exists public.learning_post_revisions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  post_id uuid not null,
  revision_number integer not null check (revision_number >= 1),
  kind text not null,
  title text not null,
  body text not null,
  due_date date,
  event_location text not null default '',
  status text not null,
  edited_by uuid not null,
  created_at timestamptz not null default now(),
  unique (school_id, post_id, revision_number),
  foreign key (school_id, post_id) references public.school_learning_posts(school_id, id) on delete cascade,
  foreign key (school_id, edited_by) references public.user_profiles(school_id, id) on delete restrict
);

create table if not exists public.learning_post_reviews (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  post_id uuid not null,
  revision_number integer not null check (revision_number >= 1),
  from_status text not null,
  to_status text not null,
  decision text not null check (decision in ('submitted', 'approved', 'changes_requested', 'archived')),
  review_note text not null default '',
  decided_by uuid not null,
  created_at timestamptz not null default now(),
  foreign key (school_id, post_id) references public.school_learning_posts(school_id, id) on delete cascade,
  foreign key (school_id, decided_by) references public.user_profiles(school_id, id) on delete restrict
);

create table if not exists public.learning_post_write_requests (
  school_id uuid not null,
  author_staff_id uuid not null,
  request_id uuid not null,
  post_id uuid not null,
  payload_hash text not null,
  created_at timestamptz not null default now(),
  primary key (school_id, author_staff_id, request_id),
  foreign key (school_id, post_id) references public.school_learning_posts(school_id, id) on delete cascade,
  foreign key (school_id, author_staff_id) references public.school_staff(school_id, id) on delete cascade
);

create index if not exists idx_learning_post_revisions_post
  on public.learning_post_revisions (school_id, post_id, revision_number desc);

create index if not exists idx_learning_post_reviews_post
  on public.learning_post_reviews (school_id, post_id, created_at desc);

alter table public.learning_post_revisions enable row level security;
alter table public.learning_post_reviews enable row level security;
alter table public.learning_post_write_requests enable row level security;

revoke all on public.learning_post_revisions, public.learning_post_reviews, public.learning_post_write_requests from public, anon, authenticated;
grant select on public.learning_post_revisions, public.learning_post_reviews to authenticated;

create policy learning_post_revisions_staff_read on public.learning_post_revisions
  for select to authenticated
  using (
    public.current_user_role() in ('teacher', 'school_admin')
    and public.can_read_learning_post(school_id, post_id)
  );

create policy learning_post_reviews_staff_read on public.learning_post_reviews
  for select to authenticated
  using (
    public.current_user_role() in ('teacher', 'school_admin')
    and public.can_read_learning_post(school_id, post_id)
  );

-- Backfill revision 1 for any existing posts
insert into public.learning_post_revisions (
  school_id, post_id, revision_number, kind, title, body, due_date, event_location, status, edited_by, created_at
)
select
  p.school_id, p.id, 1, p.kind, p.title, p.body, p.due_date, p.event_location, p.status, ss.user_id, p.created_at
from public.school_learning_posts p
join public.school_staff ss on ss.school_id = p.school_id and ss.id = p.author_staff_id
where ss.user_id is not null
  and not exists (
    select 1 from public.learning_post_revisions r where r.school_id = p.school_id and r.post_id = p.id
  );

create or replace function public.save_learning_post(
  p_school_id uuid,
  p_year_id uuid,
  p_class_id uuid,
  p_kind text,
  p_title text,
  p_body text,
  p_due_date date,
  p_location text,
  p_id uuid default null,
  p_expected_updated_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  staff uuid;
  result uuid;
  admin boolean := public.is_school_admin(p_school_id);
  v_rev integer;
  v_post public.school_learning_posts%rowtype;
begin
  if not admin and (p_class_id is null or not public.is_assigned_teacher(p_school_id, p_class_id)) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if not exists(select 1 from public.academic_years where school_id = p_school_id and id = p_year_id and is_current) then
    raise exception 'Year not current' using errcode = '22023';
  end if;
  select id into staff from public.school_staff where school_id = p_school_id and user_id = auth.uid() and is_active;
  if staff is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_id is null then
    insert into public.school_learning_posts(
      school_id, academic_year_id, class_id, author_staff_id, kind, title, body, due_date, event_location
    )
    values(
      p_school_id, p_year_id, p_class_id, staff, p_kind, btrim(p_title), btrim(p_body), p_due_date, btrim(coalesce(p_location, ''))
    )
    returning * into v_post;
    result := v_post.id;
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
       and (admin or author_staff_id = staff)
       and status in ('draft', 'changes_requested')
       and updated_at = p_expected_updated_at
    returning * into v_post;
    if not found then
      raise exception 'Post changed or is not editable' using errcode = '40001';
    end if;
    result := v_post.id;
  end if;

  select coalesce(max(r.revision_number), 0) + 1
    into v_rev
  from public.learning_post_revisions r
  where r.school_id = p_school_id
    and r.post_id = result;

  insert into public.learning_post_revisions (
    school_id, post_id, revision_number, kind, title, body, due_date, event_location, status, edited_by
  )
  values (
    p_school_id, result, v_rev, v_post.kind, v_post.title, v_post.body, v_post.due_date, v_post.event_location, v_post.status, auth.uid()
  );

  return result;
end;
$$;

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
  p_expected_updated_at timestamptz default null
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
    select *
      into v_old
    from public.school_learning_posts slp
    where slp.school_id = p_school_id
      and slp.author_staff_id = v_staff
      and slp.request_id = p_request_id;

    if found then
      if v_old.academic_year_id = p_year_id
         and v_old.class_id is not distinct from p_class_id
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
      school_id, academic_year_id, class_id, author_staff_id, kind, title, body, due_date, event_location, request_id
    )
    values (
      p_school_id, p_year_id, p_class_id, v_staff, p_kind, btrim(p_title), btrim(p_body), p_due_date, btrim(coalesce(p_location, '')), p_request_id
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
  admin boolean := public.is_school_admin(p_school_id);
  author boolean;
  v_rev integer;
  v_decision text;
begin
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

commit;
