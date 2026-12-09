-- ============================================================================
-- CLASSIO Migration 202612090002: Transfers, Academic-Year Rollover & History
-- ============================================================================
-- Agreed Phase 3 Rules:
--   1. Effective dates: Immediate transitions up to today IST
--      (p_effective_date <= today_ist). Old enrolment closes with
--      ended_at = greatest(enrolled_at, effective_date - 1) and status
--      'transferred' (in-year) or 'promoted'/'completed' (rollover).
--   2. Historical access:
--      - Former/unassigned teachers lose operational & roster access immediately.
--      - School administrators retain full school history across enrolments.
--      - Verified families can read historical attendance, fees, and
--        assessments on prior enrolments while current views reflect the
--        new active enrolment.
--   3. Idempotency & atomicity: Each transition executes in one transaction
--      and deduplicates retries via (school_id, request_id).
-- ============================================================================

begin;

-- 1. Allow 'transferred' status on student_enrollments
do $$
declare
  v_con text;
begin
  for v_con in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'student_enrollments'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%status%'
  loop
    execute format('alter table public.student_enrollments drop constraint %I', v_con);
  end loop;
end $$;

alter table public.student_enrollments
  add constraint student_enrollments_status_check
  check (status in ('active', 'transferred', 'promoted', 'completed', 'withdrawn'));

-- 2. Transition ledger for idempotency & auditability
create table if not exists public.enrollment_transitions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  request_id uuid not null,
  transition_type text not null check (transition_type in ('transfer', 'promotion', 'completion')),
  student_id uuid not null,
  from_enrollment_id uuid not null,
  to_enrollment_id uuid,
  from_academic_year_id uuid not null,
  to_academic_year_id uuid,
  from_class_id uuid not null,
  to_class_id uuid,
  effective_date date not null,
  new_roll_number text not null default '',
  reason text not null default '' check (length(reason) <= 500),
  performed_by uuid not null,
  created_at timestamptz not null default now(),
  unique (school_id, request_id),
  foreign key (school_id, student_id) references public.students(school_id, id) on delete restrict,
  foreign key (school_id, from_enrollment_id) references public.student_enrollments(school_id, id) on delete restrict,
  foreign key (school_id, to_enrollment_id) references public.student_enrollments(school_id, id) on delete restrict,
  foreign key (school_id, from_academic_year_id, from_class_id) references public.classes(school_id, academic_year_id, id) on delete restrict,
  foreign key (school_id, to_academic_year_id, to_class_id) references public.classes(school_id, academic_year_id, id) on delete restrict,
  foreign key (school_id, performed_by) references public.user_profiles(school_id, id) on delete restrict
);

create index if not exists idx_enrollment_transitions_student
  on public.enrollment_transitions (school_id, student_id, created_at desc);

alter table public.enrollment_transitions enable row level security;
revoke all on public.enrollment_transitions from public, anon, authenticated;
grant select on public.enrollment_transitions to authenticated;

create policy enrollment_transitions_admin_read on public.enrollment_transitions
  for select to authenticated
  using (public.is_school_admin(school_id));

-- 3. Tighten teacher access so former/non-current enrolments are excluded immediately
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
    join public.academic_years y
      on y.school_id = se.school_id
     and y.id = se.academic_year_id
    where se.school_id = p_school_id
      and se.student_id = p_student_id
      and y.is_current = true
      and se.status = 'active'
      and se.enrolled_at <= (now() at time zone 'Asia/Kolkata')::date
      and (se.ended_at is null or se.ended_at >= (now() at time zone 'Asia/Kolkata')::date)
      and public.is_assigned_teacher(se.school_id, se.class_id)
  );
$$;

drop policy if exists "Teacher reads assigned class enrollments" on public.student_enrollments;
create policy "Teacher reads assigned class enrollments" on public.student_enrollments
  for select to authenticated
  using (
    public.is_assigned_teacher(school_id, class_id)
    and status = 'active'
    and enrolled_at <= (now() at time zone 'Asia/Kolkata')::date
    and (ended_at is null or ended_at >= (now() at time zone 'Asia/Kolkata')::date)
    and exists (
      select 1
      from public.academic_years y
      where y.school_id = student_enrollments.school_id
        and y.id = student_enrollments.academic_year_id
        and y.is_current = true
    )
  );

-- 4. Verified family historical access for attendance, fees, assessments, and enrolment history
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
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    e.id,
    s.id,
    e.school_id,
    e.academic_year_id,
    y.name,
    y.is_current,
    e.class_id,
    c.name,
    e.roll_number,
    e.status,
    e.enrolled_at,
    e.ended_at,
    s.full_name
  from public.student_enrollments e
  join public.students s on s.school_id = e.school_id and s.id = e.student_id
  join public.classes c on c.school_id = e.school_id and c.id = e.class_id
  join public.academic_years y on y.school_id = e.school_id and y.id = e.academic_year_id
  where public.current_active_family_id() is not null
    and public.is_verified_family_for_student(s.school_id, s.id)
    and s.status in ('active', 'graduated')
    and e.status in ('active', 'transferred', 'promoted', 'completed')
  order by e.enrolled_at desc, e.created_at desc, e.id;
$$;

create or replace function public.get_my_child_attendance(p_enrollment_id uuid)
returns table(attendance_date date, status text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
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
$$;

create or replace function public.get_my_child_fees(p_enrollment_id uuid)
returns table(id uuid, label text, due_date date, amount_paise integer, paid_paise bigint)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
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
$$;

create or replace function public.get_my_child_progress(p_enrollment_id uuid)
returns table(id uuid, subject text, assessment text, assessment_date date, score numeric, max_score numeric)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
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
$$;

revoke all on function public.get_my_family_enrollment_history() from public, anon;
grant execute on function public.get_my_family_enrollment_history() to authenticated;

-- 5. Academic year & class management RPCs (AAL2 admin)
create or replace function public.admin_create_academic_year(
  p_school_id uuid,
  p_name text,
  p_start_date date,
  p_end_date date,
  p_make_current boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_id uuid;
begin
  if not public.is_school_admin(p_school_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if length(v_name) not between 1 and 80 or p_start_date is null or p_end_date is null or p_end_date <= p_start_date then
    raise exception 'Invalid academic year details' using errcode = '22023';
  end if;

  if coalesce(p_make_current, false) then
    update public.academic_years
       set is_current = false
     where school_id = p_school_id
       and is_current = true;
  end if;

  insert into public.academic_years (school_id, name, start_date, end_date, is_current)
  values (p_school_id, v_name, p_start_date, p_end_date, coalesce(p_make_current, false))
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.admin_set_current_academic_year(
  p_school_id uuid,
  p_academic_year_id uuid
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

  if not exists (
    select 1 from public.academic_years where school_id = p_school_id and id = p_academic_year_id
  ) then
    raise exception 'Academic year not found' using errcode = 'P0002';
  end if;

  update public.academic_years
     set is_current = false
   where school_id = p_school_id
     and is_current = true
     and id <> p_academic_year_id;

  update public.academic_years
     set is_current = true
   where school_id = p_school_id
     and id = p_academic_year_id;

  return true;
end;
$$;

create or replace function public.admin_create_class(
  p_school_id uuid,
  p_academic_year_id uuid,
  p_grade_code text,
  p_name text,
  p_subject_focus text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_grade text := btrim(coalesce(p_grade_code, ''));
  v_name text := btrim(coalesce(p_name, ''));
  v_focus text := btrim(coalesce(p_subject_focus, ''));
  v_id uuid;
begin
  if not public.is_school_admin(p_school_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if length(v_grade) not between 1 and 40 or length(v_name) not between 1 and 120 or length(v_focus) > 200 then
    raise exception 'Invalid class details' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.academic_years where school_id = p_school_id and id = p_academic_year_id
  ) then
    raise exception 'Academic year not found' using errcode = '22023';
  end if;

  insert into public.classes (school_id, academic_year_id, grade_code, name, subject_focus)
  values (p_school_id, p_academic_year_id, v_grade, v_name, v_focus)
  returning id into v_id;

  return v_id;
end;
$$;

-- 6. Atomic, idempotent in-year transfer & academic-year rollover RPCs
create or replace function public.admin_transfer_enrollment(
  p_school_id uuid,
  p_from_enrollment_id uuid,
  p_to_class_id uuid,
  p_new_roll_number text,
  p_effective_date date,
  p_request_id uuid,
  p_reason text default '',
  p_carry_transport boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_roll text := btrim(coalesce(p_new_roll_number, ''));
  v_reason text := btrim(coalesce(p_reason, ''));
  v_existing public.enrollment_transitions%rowtype;
  v_from public.student_enrollments%rowtype;
  v_student public.students%rowtype;
  v_new_id uuid;
begin
  if not public.is_school_admin(p_school_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_request_id is null
     or length(v_roll) not between 1 and 40
     or length(v_reason) > 500
     or p_effective_date is null then
    raise exception 'Invalid transfer parameters' using errcode = '22023';
  end if;

  if p_effective_date > v_today then
    raise exception 'Effective date cannot be in the future' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_school_id::text || ':' || p_request_id::text, 0));

  select *
    into v_from
  from public.student_enrollments se
  where se.school_id = p_school_id
    and se.id = p_from_enrollment_id
  for update;

  if not found then
    raise exception 'Source enrolment not found' using errcode = 'P0002';
  end if;

  select *
    into v_existing
  from public.enrollment_transitions et
  where et.school_id = p_school_id
    and et.request_id = p_request_id;

  if found then
    if v_existing.transition_type = 'transfer'
       and v_existing.from_enrollment_id = p_from_enrollment_id
       and v_existing.to_class_id = p_to_class_id
       and v_existing.effective_date = p_effective_date
       and v_existing.new_roll_number = v_roll
       and v_existing.reason = v_reason then
      return v_existing.to_enrollment_id;
    end if;
    raise exception 'Request identifier already used for a different transition' using errcode = '22023';
  end if;

  if v_from.status <> 'active' then
    raise exception 'Source enrolment is no longer active; refresh and try again' using errcode = '40001';
  end if;

  select *
    into v_student
  from public.students s
  where s.school_id = p_school_id
    and s.id = v_from.student_id
  for update;

  if not found or v_student.status <> 'active' then
    raise exception 'Pupil is not active' using errcode = '22023';
  end if;

  if p_effective_date < v_from.enrolled_at then
    raise exception 'Effective date cannot precede source enrolment start date' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.classes c
    where c.school_id = p_school_id
      and c.academic_year_id = v_from.academic_year_id
      and c.id = p_to_class_id
  ) then
    raise exception 'Target class must belong to the same school and academic year' using errcode = '22023';
  end if;

  if p_to_class_id = v_from.class_id then
    raise exception 'Target class must differ from current class' using errcode = '22023';
  end if;

  update public.student_enrollments
     set status = 'transferred',
         ended_at = greatest(v_from.enrolled_at, (p_effective_date - 1)),
         updated_at = now()
   where id = v_from.id
     and school_id = p_school_id;

  insert into public.student_enrollments (
    school_id,
    student_id,
    academic_year_id,
    class_id,
    roll_number,
    status,
    enrolled_at
  )
  values (
    p_school_id,
    v_from.student_id,
    v_from.academic_year_id,
    p_to_class_id,
    v_roll,
    'active',
    p_effective_date
  )
  returning id into v_new_id;

  if coalesce(p_carry_transport, false) then
    insert into public.transport_assignments (
      school_id,
      enrollment_id,
      route_id,
      stop_name,
      pickup_time,
      dropoff_time
    )
    select
      ta.school_id,
      v_new_id,
      ta.route_id,
      ta.stop_name,
      ta.pickup_time,
      ta.dropoff_time
    from public.transport_assignments ta
    where ta.school_id = p_school_id
      and ta.enrollment_id = v_from.id
    on conflict (school_id, enrollment_id) do nothing;
  end if;

  insert into public.enrollment_transitions (
    school_id,
    request_id,
    transition_type,
    student_id,
    from_enrollment_id,
    to_enrollment_id,
    from_academic_year_id,
    to_academic_year_id,
    from_class_id,
    to_class_id,
    effective_date,
    new_roll_number,
    reason,
    performed_by
  )
  values (
    p_school_id,
    p_request_id,
    'transfer',
    v_from.student_id,
    v_from.id,
    v_new_id,
    v_from.academic_year_id,
    v_from.academic_year_id,
    v_from.class_id,
    p_to_class_id,
    p_effective_date,
    v_roll,
    v_reason,
    auth.uid()
  );

  return v_new_id;
end;
$$;

create or replace function public.admin_promote_enrollment(
  p_school_id uuid,
  p_from_enrollment_id uuid,
  p_to_academic_year_id uuid,
  p_to_class_id uuid,
  p_new_roll_number text,
  p_effective_date date,
  p_request_id uuid,
  p_reason text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_roll text := btrim(coalesce(p_new_roll_number, ''));
  v_reason text := btrim(coalesce(p_reason, ''));
  v_existing public.enrollment_transitions%rowtype;
  v_from public.student_enrollments%rowtype;
  v_student public.students%rowtype;
  v_from_year public.academic_years%rowtype;
  v_to_year public.academic_years%rowtype;
  v_new_id uuid;
begin
  if not public.is_school_admin(p_school_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_request_id is null
     or length(v_roll) not between 1 and 40
     or length(v_reason) > 500
     or p_effective_date is null then
    raise exception 'Invalid promotion parameters' using errcode = '22023';
  end if;

  if p_effective_date > v_today then
    raise exception 'Effective date cannot be in the future' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_school_id::text || ':' || p_request_id::text, 0));

  select *
    into v_from
  from public.student_enrollments se
  where se.school_id = p_school_id
    and se.id = p_from_enrollment_id
  for update;

  if not found then
    raise exception 'Source enrolment not found' using errcode = 'P0002';
  end if;

  select *
    into v_existing
  from public.enrollment_transitions et
  where et.school_id = p_school_id
    and et.request_id = p_request_id;

  if found then
    if v_existing.transition_type = 'promotion'
       and v_existing.from_enrollment_id = p_from_enrollment_id
       and v_existing.to_academic_year_id = p_to_academic_year_id
       and v_existing.to_class_id = p_to_class_id
       and v_existing.effective_date = p_effective_date
       and v_existing.new_roll_number = v_roll
       and v_existing.reason = v_reason then
      return v_existing.to_enrollment_id;
    end if;
    raise exception 'Request identifier already used for a different transition' using errcode = '22023';
  end if;

  if v_from.status <> 'active' then
    raise exception 'Source enrolment is no longer active; refresh and try again' using errcode = '40001';
  end if;

  select *
    into v_student
  from public.students s
  where s.school_id = p_school_id
    and s.id = v_from.student_id
  for update;

  if not found or v_student.status <> 'active' then
    raise exception 'Pupil is not active' using errcode = '22023';
  end if;

  if p_to_academic_year_id = v_from.academic_year_id then
    raise exception 'Promotion requires a different target academic year' using errcode = '22023';
  end if;

  select * into v_from_year from public.academic_years where school_id = p_school_id and id = v_from.academic_year_id;
  select * into v_to_year from public.academic_years where school_id = p_school_id and id = p_to_academic_year_id;

  if v_to_year.id is null or v_to_year.start_date < v_from_year.start_date then
    raise exception 'Target academic year cannot precede source academic year' using errcode = '22023';
  end if;

  if p_effective_date < v_from.enrolled_at then
    raise exception 'Effective date cannot precede source enrolment start date' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.classes c
    where c.school_id = p_school_id
      and c.academic_year_id = p_to_academic_year_id
      and c.id = p_to_class_id
  ) then
    raise exception 'Target class not found for target academic year' using errcode = '22023';
  end if;

  update public.student_enrollments
     set status = 'promoted',
         ended_at = greatest(v_from.enrolled_at, least(v_from_year.end_date, (p_effective_date - 1))),
         updated_at = now()
   where id = v_from.id
     and school_id = p_school_id;

  insert into public.student_enrollments (
    school_id,
    student_id,
    academic_year_id,
    class_id,
    roll_number,
    status,
    enrolled_at
  )
  values (
    p_school_id,
    v_from.student_id,
    p_to_academic_year_id,
    p_to_class_id,
    v_roll,
    'active',
    p_effective_date
  )
  returning id into v_new_id;

  insert into public.enrollment_transitions (
    school_id,
    request_id,
    transition_type,
    student_id,
    from_enrollment_id,
    to_enrollment_id,
    from_academic_year_id,
    to_academic_year_id,
    from_class_id,
    to_class_id,
    effective_date,
    new_roll_number,
    reason,
    performed_by
  )
  values (
    p_school_id,
    p_request_id,
    'promotion',
    v_from.student_id,
    v_from.id,
    v_new_id,
    v_from.academic_year_id,
    p_to_academic_year_id,
    v_from.class_id,
    p_to_class_id,
    p_effective_date,
    v_roll,
    v_reason,
    auth.uid()
  );

  return v_new_id;
end;
$$;

create or replace function public.admin_complete_enrollment(
  p_school_id uuid,
  p_from_enrollment_id uuid,
  p_effective_date date,
  p_mark_graduated boolean default false,
  p_request_id uuid default gen_random_uuid(),
  p_reason text default ''
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_existing public.enrollment_transitions%rowtype;
  v_from public.student_enrollments%rowtype;
begin
  if not public.is_school_admin(p_school_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_request_id is null or length(v_reason) > 500 or p_effective_date is null or p_effective_date > v_today then
    raise exception 'Invalid completion parameters' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_school_id::text || ':' || p_request_id::text, 0));

  select *
    into v_from
  from public.student_enrollments se
  where se.school_id = p_school_id
    and se.id = p_from_enrollment_id
  for update;

  if not found then
    raise exception 'Source enrolment not found' using errcode = 'P0002';
  end if;

  select *
    into v_existing
  from public.enrollment_transitions et
  where et.school_id = p_school_id
    and et.request_id = p_request_id;

  if found then
    if v_existing.transition_type = 'completion'
       and v_existing.from_enrollment_id = p_from_enrollment_id
       and v_existing.effective_date = p_effective_date
       and v_existing.reason = v_reason then
      return true;
    end if;
    raise exception 'Request identifier already used for a different transition' using errcode = '22023';
  end if;

  if v_from.status <> 'active' then
    raise exception 'Source enrolment is no longer active; refresh and try again' using errcode = '40001';
  end if;

  if p_effective_date < v_from.enrolled_at then
    raise exception 'Effective date cannot precede enrolment start date' using errcode = '22023';
  end if;

  update public.student_enrollments
     set status = 'completed',
         ended_at = p_effective_date,
         updated_at = now()
   where id = v_from.id
     and school_id = p_school_id;

  if coalesce(p_mark_graduated, false) then
    update public.students
       set status = 'graduated',
           updated_at = now()
     where id = v_from.student_id
       and school_id = p_school_id;
  end if;

  insert into public.enrollment_transitions (
    school_id,
    request_id,
    transition_type,
    student_id,
    from_enrollment_id,
    to_enrollment_id,
    from_academic_year_id,
    to_academic_year_id,
    from_class_id,
    to_class_id,
    effective_date,
    new_roll_number,
    reason,
    performed_by
  )
  values (
    p_school_id,
    p_request_id,
    'completion',
    v_from.student_id,
    v_from.id,
    null,
    v_from.academic_year_id,
    null,
    v_from.class_id,
    null,
    p_effective_date,
    '',
    v_reason,
    auth.uid()
  );

  return true;
end;
$$;

-- 7. Idempotent companion RPCs for fee charges and learning post drafts
-- (Preserves existing create_fee_charge and save_learning_post signatures.)
alter table public.fee_charges
  add column if not exists request_id uuid;

create unique index if not exists idx_fee_charges_school_request
  on public.fee_charges (school_id, request_id)
  where request_id is not null;

create or replace function public.create_fee_charge_idempotent(
  p_school_id uuid,
  p_enrollment_id uuid,
  p_label text,
  p_due_date date,
  p_amount_paise integer,
  p_request_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old public.fee_charges%rowtype;
  v_result uuid;
begin
  if not public.is_school_admin(p_school_id) or not public.can_staff_operate_enrollment(p_school_id, p_enrollment_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_request_id is null then
    raise exception 'Request identifier is required' using errcode = '22023';
  end if;

  perform 1 from public.student_enrollments where school_id = p_school_id and id = p_enrollment_id for update;

  select *
    into v_old
  from public.fee_charges fc
  where fc.school_id = p_school_id
    and fc.request_id = p_request_id;

  if found then
    if v_old.enrollment_id = p_enrollment_id
       and v_old.label = btrim(coalesce(p_label, ''))
       and v_old.due_date = p_due_date
       and v_old.amount_paise = p_amount_paise then
      return v_old.id;
    end if;
    raise exception 'Request identifier already used' using errcode = '22023';
  end if;

  insert into public.fee_charges (school_id, enrollment_id, label, due_date, amount_paise, request_id)
  values (p_school_id, p_enrollment_id, btrim(p_label), p_due_date, p_amount_paise, p_request_id)
  returning id into v_result;

  return v_result;
end;
$$;

alter table public.school_learning_posts
  add column if not exists request_id uuid;

create unique index if not exists idx_learning_posts_author_request
  on public.school_learning_posts (school_id, author_staff_id, request_id)
  where request_id is not null;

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
set search_path = public, pg_temp
as $$
declare
  v_staff uuid;
  v_result uuid;
  v_admin boolean := public.is_school_admin(p_school_id);
  v_old public.school_learning_posts%rowtype;
begin
  if not v_admin and (p_class_id is null or not public.is_assigned_teacher(p_school_id, p_class_id)) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if not exists (select 1 from public.academic_years where school_id = p_school_id and id = p_year_id and is_current) then
    raise exception 'Year not current' using errcode = '22023';
  end if;

  select id into v_staff
  from public.school_staff
  where school_id = p_school_id and user_id = auth.uid() and is_active;

  if v_staff is null then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_id is null then
    if p_request_id is null then
      raise exception 'Request identifier is required' using errcode = '22023';
    end if;

    perform 1 from public.school_staff where school_id = p_school_id and id = v_staff for update;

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
    returning id into v_result;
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
    returning id into v_result;

    if not found then
      raise exception 'Post changed or is not editable' using errcode = '40001';
    end if;
  end if;

  return v_result;
end;
$$;

revoke all on function public.admin_create_academic_year(uuid, text, date, date, boolean) from public, anon;
revoke all on function public.admin_set_current_academic_year(uuid, uuid) from public, anon;
revoke all on function public.admin_create_class(uuid, uuid, text, text, text) from public, anon;
revoke all on function public.admin_transfer_enrollment(uuid, uuid, uuid, text, date, uuid, text, boolean) from public, anon;
revoke all on function public.admin_promote_enrollment(uuid, uuid, uuid, uuid, text, date, uuid, text) from public, anon;
revoke all on function public.admin_complete_enrollment(uuid, uuid, date, boolean, uuid, text) from public, anon;
revoke all on function public.create_fee_charge_idempotent(uuid, uuid, text, date, integer, uuid) from public, anon;
revoke all on function public.save_learning_post_idempotent(uuid, uuid, uuid, text, text, text, date, text, uuid, uuid, timestamptz) from public, anon;

grant execute on function public.admin_create_academic_year(uuid, text, date, date, boolean) to authenticated;
grant execute on function public.admin_set_current_academic_year(uuid, uuid) to authenticated;
grant execute on function public.admin_create_class(uuid, uuid, text, text, text) to authenticated;
grant execute on function public.admin_transfer_enrollment(uuid, uuid, uuid, text, date, uuid, text, boolean) to authenticated;
grant execute on function public.admin_promote_enrollment(uuid, uuid, uuid, uuid, text, date, uuid, text) to authenticated;
grant execute on function public.admin_complete_enrollment(uuid, uuid, date, boolean, uuid, text) to authenticated;
grant execute on function public.create_fee_charge_idempotent(uuid, uuid, text, date, integer, uuid) to authenticated;
grant execute on function public.save_learning_post_idempotent(uuid, uuid, uuid, text, text, text, date, text, uuid, uuid, timestamptz) to authenticated;

commit;
