-- Phase 5 foundation: real application -> student/enrollment transaction,
-- class-assignment notifications, and daily pupil attendance.
-- Apply only after review of the existing three migration versions.
begin;

create table public.admission_applications (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  academic_year_id uuid not null,
  class_id uuid not null,
  application_reference text not null check (length(btrim(application_reference)) between 1 and 80),
  pupil_name text not null check (length(btrim(pupil_name)) between 1 and 150),
  guardian_name text not null check (length(btrim(guardian_name)) between 1 and 150),
  guardian_contact text not null default '' check (length(guardian_contact)<=180),
  received_on date not null default ((now() at time zone 'Asia/Kolkata')::date),
  status text not null default 'new' check (status in ('new','under_review','offered','waitlisted','not_admitted','withdrawn','enrolled')),
  student_id uuid,
  enrollment_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, application_reference),
  foreign key (school_id, academic_year_id, class_id) references public.classes(school_id, academic_year_id, id) on delete restrict,
  foreign key (school_id, student_id) references public.students(school_id,id) on delete restrict,
  foreign key (school_id, enrollment_id) references public.student_enrollments(school_id,id) on delete restrict,
  check ((status='enrolled' and student_id is not null and enrollment_id is not null) or
         (status<>'enrolled' and student_id is null and enrollment_id is null))
);
alter table public.admission_applications enable row level security;
revoke all on public.admission_applications from public,anon,authenticated;
grant select on public.admission_applications to authenticated;
grant insert (school_id,academic_year_id,class_id,application_reference,pupil_name,guardian_name,guardian_contact,received_on,status)
  on public.admission_applications to authenticated;
grant update (class_id,pupil_name,guardian_name,guardian_contact,received_on,status,updated_at)
  on public.admission_applications to authenticated;
create policy admission_admin_read on public.admission_applications for select to authenticated using(public.is_school_admin(school_id));
create policy admission_admin_create on public.admission_applications for insert to authenticated with check(public.is_school_admin(school_id) and status<>'enrolled');
create policy admission_admin_edit on public.admission_applications for update to authenticated using(public.is_school_admin(school_id) and status<>'enrolled') with check(public.is_school_admin(school_id) and status<>'enrolled');

create table public.enrollment_notifications (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  enrollment_id uuid not null,
  class_id uuid not null,
  staff_id uuid not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique(school_id,enrollment_id,class_id,staff_id),
  foreign key(school_id,enrollment_id) references public.student_enrollments(school_id,id) on delete cascade,
  foreign key(school_id,class_id,staff_id) references public.teacher_class_assignments(school_id,class_id,staff_id) on delete cascade
);
create index enrollment_notifications_recipient_idx on public.enrollment_notifications(school_id,staff_id,created_at desc);
alter table public.enrollment_notifications enable row level security;
revoke all on public.enrollment_notifications from public,anon,authenticated;
grant select on public.enrollment_notifications to authenticated;
create policy enrollment_notification_recipient_read on public.enrollment_notifications for select to authenticated
using (
  public.is_assigned_teacher(school_id,class_id)
  and exists(select 1 from public.school_staff s
    where s.school_id=enrollment_notifications.school_id and s.id=enrollment_notifications.staff_id and s.user_id=auth.uid() and s.is_active)
  and exists(select 1 from public.student_enrollments e
    where e.school_id=enrollment_notifications.school_id and e.id=enrollment_notifications.enrollment_id
      and e.class_id=enrollment_notifications.class_id and e.status='active'
      and e.enrolled_at<=(now() at time zone 'Asia/Kolkata')::date
      and (e.ended_at is null or e.ended_at>=(now() at time zone 'Asia/Kolkata')::date)
      and exists(select 1 from public.academic_years y where y.school_id=e.school_id and y.id=e.academic_year_id and y.is_current))
);

create function public.notify_teacher_enrollment() returns trigger language plpgsql security definer
set search_path=public,pg_temp as $$
begin
  if new.status <> 'active' then return new; end if;
  if tg_op='UPDATE' then
    if old.status='active' and old.class_id=new.class_id then return new; end if;
  end if;
  insert into public.enrollment_notifications(school_id,enrollment_id,class_id,staff_id)
  select new.school_id,new.id,new.class_id,a.staff_id
  from public.teacher_class_assignments a
  join public.school_staff ss on ss.school_id=a.school_id and ss.id=a.staff_id
  join public.user_profiles up on up.school_id=ss.school_id and up.id=ss.user_id
  where a.school_id=new.school_id and a.academic_year_id=new.academic_year_id and a.class_id=new.class_id
    and ss.is_active and ss.staff_role='teacher' and up.status='active' and up.role='teacher'
  on conflict(school_id,enrollment_id,class_id,staff_id) do nothing;
  return new;
end;
$$;
revoke all on function public.notify_teacher_enrollment() from public,anon,authenticated;
create trigger notify_teacher_enrollment_after_write
after insert or update of status,class_id on public.student_enrollments
for each row execute function public.notify_teacher_enrollment();

-- The function executes the two inserts and application update in one transaction;
-- unique constraints reject duplicate admission codes and class roll numbers.
create function public.confirm_admission(p_school_id uuid,p_application_id uuid,p_admission_code text,p_roll_number text)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.admission_applications%rowtype; sid uuid; eid uuid;
begin
  if not public.is_school_admin(p_school_id) then raise exception 'Access denied' using errcode='42501'; end if;
  select * into a from public.admission_applications where school_id=p_school_id and id=p_application_id for update;
  if not found then raise exception 'Application not found' using errcode='P0002'; end if;
  if a.status='enrolled' then return a.enrollment_id; end if;
  if a.status<>'offered' then raise exception 'An offer is required before enrolment' using errcode='22023'; end if;
  if p_admission_code is null or length(btrim(p_admission_code)) not between 1 and 80
      or p_roll_number is null or length(btrim(p_roll_number)) not between 1 and 40 then
    raise exception 'Invalid admission code or roll number' using errcode='22023'; end if;
  if not exists(select 1 from public.academic_years y where y.school_id=a.school_id and y.id=a.academic_year_id and y.is_current) then
    raise exception 'Academic year is not current' using errcode='22023'; end if;
  insert into public.students(school_id, admission_code, full_name)
  values(a.school_id,btrim(p_admission_code),btrim(a.pupil_name)) returning id into sid;
  insert into public.student_enrollments(school_id,student_id,academic_year_id,class_id,roll_number,enrolled_at)
  values(a.school_id,sid,a.academic_year_id,a.class_id,btrim(p_roll_number),(now() at time zone 'Asia/Kolkata')::date) returning id into eid;
  update public.admission_applications set status='enrolled',student_id=sid,enrollment_id=eid,updated_at=now() where id=a.id;
  return eid;
end; $$;
revoke all on function public.confirm_admission(uuid,uuid,text,text) from public,anon;
grant execute on function public.confirm_admission(uuid,uuid,text,text) to authenticated;

-- Only an assigned recipient can mark their own alert read.
create function public.mark_enrollment_notification_read(p_notification_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  update public.enrollment_notifications n set read_at=coalesce(n.read_at,now())
  where n.id=p_notification_id and public.is_assigned_teacher(n.school_id,n.class_id)
    and exists(select 1 from public.school_staff s where s.school_id=n.school_id and s.id=n.staff_id and s.user_id=auth.uid() and s.is_active)
    and exists(select 1 from public.student_enrollments e where e.school_id=n.school_id and e.id=n.enrollment_id and e.class_id=n.class_id and e.status='active'
      and e.enrolled_at<=(now() at time zone 'Asia/Kolkata')::date
      and (e.ended_at is null or e.ended_at>=(now() at time zone 'Asia/Kolkata')::date)
      and exists(select 1 from public.academic_years y where y.school_id=e.school_id and y.id=e.academic_year_id and y.is_current));
  return found;
end; $$;
revoke all on function public.mark_enrollment_notification_read(uuid) from public,anon;
grant execute on function public.mark_enrollment_notification_read(uuid) to authenticated;

create table public.pupil_attendance (
  school_id uuid not null,
  enrollment_id uuid not null,
  attendance_date date not null,
  status text not null check(status in ('present','absent','not_marked')),
  recorded_by uuid not null,
  updated_at timestamptz not null default now(),
  primary key(school_id,enrollment_id,attendance_date),
  foreign key(school_id,enrollment_id) references public.student_enrollments(school_id,id) on delete restrict,
  foreign key(school_id,recorded_by) references public.user_profiles(school_id,id) on delete restrict
);
alter table public.pupil_attendance enable row level security;
revoke all on public.pupil_attendance from public,anon,authenticated;
grant select on public.pupil_attendance to authenticated;
create policy attendance_staff_read on public.pupil_attendance for select to authenticated
using(public.is_school_admin(school_id) or exists (
 select 1 from public.student_enrollments e where e.school_id=pupil_attendance.school_id and e.id=pupil_attendance.enrollment_id
 and public.is_assigned_teacher(e.school_id,e.class_id)
 and e.status='active' and pupil_attendance.attendance_date=(now() at time zone 'Asia/Kolkata')::date
 and e.enrolled_at<=pupil_attendance.attendance_date and (e.ended_at is null or e.ended_at>=pupil_attendance.attendance_date)
 and exists(select 1 from public.academic_years y where y.school_id=e.school_id and y.id=e.academic_year_id and y.is_current)
));
create function public.record_pupil_attendance(p_school_id uuid,p_enrollment_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare e public.student_enrollments%rowtype; today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if p_status is null or p_status not in ('present','absent','not_marked') then raise exception 'Invalid attendance status' using errcode='22023'; end if;
  select * into e from public.student_enrollments where school_id=p_school_id and id=p_enrollment_id;
  if not found or not (public.is_school_admin(p_school_id) or public.is_assigned_teacher(p_school_id,e.class_id)) then
    raise exception 'Access denied' using errcode='42501'; end if;
  if e.status<>'active' or e.enrolled_at>today or (e.ended_at is not null and e.ended_at<today)
    or not exists(select 1 from public.academic_years y where y.school_id=e.school_id and y.id=e.academic_year_id and y.is_current)
    or not exists(select 1 from public.students s where s.school_id=e.school_id and s.id=e.student_id and s.status='active') then
    raise exception 'Pupil is not currently enrolled' using errcode='22023'; end if;
  insert into public.pupil_attendance(school_id,enrollment_id,attendance_date,status,recorded_by)
    values(p_school_id,p_enrollment_id,today,p_status,auth.uid())
    on conflict(school_id,enrollment_id,attendance_date) do update set status=excluded.status,recorded_by=excluded.recorded_by,updated_at=now();
  return true;
end; $$;
revoke all on function public.record_pupil_attendance(uuid,uuid,text) from public,anon;
grant execute on function public.record_pupil_attendance(uuid,uuid,text) to authenticated;

commit;
