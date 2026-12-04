-- Candidate migration: validate in isolation and review before applying to shared classio-dev.
begin;
create extension if not exists btree_gist with schema extensions;

create table public.school_timetable_periods (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  class_id uuid not null,
  teacher_id uuid not null,
  day_of_week smallint not null check(day_of_week between 1 and 7),
  start_minute integer not null check(start_minute between 480 and 1079),
  end_minute integer not null check(end_minute between 481 and 1080),
  subject text not null check(length(btrim(subject)) between 1 and 100),
  title text not null check(length(btrim(title)) between 1 and 180),
  room text not null default '' check(length(room)<=100),
  description text not null default '' check(length(description)<=1000),
  updated_at timestamptz not null default now(),
  check(start_minute<end_minute),
  foreign key(school_id,academic_year_id,class_id) references public.classes(school_id,academic_year_id,id) on delete restrict,
  foreign key(school_id,class_id,teacher_id) references public.teacher_class_assignments(school_id,class_id,staff_id) on delete restrict,
  exclude using gist (school_id with =, academic_year_id with =, day_of_week with =, class_id with =, int4range(start_minute,end_minute,'[)') with &&),
  exclude using gist (school_id with =, academic_year_id with =, day_of_week with =, teacher_id with =, int4range(start_minute,end_minute,'[)') with &&),
  exclude using gist (school_id with =, academic_year_id with =, day_of_week with =, lower(btrim(room)) with =, int4range(start_minute,end_minute,'[)') with &&) where (btrim(room)<>'')
);

-- The family helper participates in the current-enrollment check without
-- making student records broadly readable by guardians.
create function public.is_family_for_current_class(p_school_id uuid,p_class_id uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists (
  select 1 from public.student_enrollments e
  join public.academic_years y on y.school_id=e.school_id and y.id=e.academic_year_id
  join public.students s on s.school_id=e.school_id and s.id=e.student_id
  where e.school_id=p_school_id and e.class_id=p_class_id
   and y.is_current and s.status='active' and e.status='active'
   and e.enrolled_at<=(now() at time zone 'Asia/Kolkata')::date
   and (e.ended_at is null or e.ended_at>=(now() at time zone 'Asia/Kolkata')::date)
   and public.is_verified_family_for_student(e.school_id,e.student_id)
 );
$$;
revoke all on function public.is_family_for_current_class(uuid,uuid) from public,anon;
grant execute on function public.is_family_for_current_class(uuid,uuid) to authenticated;

alter table public.school_timetable_periods enable row level security;
revoke all on public.school_timetable_periods from public,anon,authenticated;
grant select on public.school_timetable_periods to authenticated;
-- Writes use a checked RPC, not direct table privileges.
create policy timetable_read on public.school_timetable_periods for select to authenticated
using (
  public.is_school_admin(school_id)
  or (
    exists(select 1 from public.academic_years y where y.school_id=school_timetable_periods.school_id and y.id=school_timetable_periods.academic_year_id and y.is_current)
    and public.is_assigned_teacher(school_id,class_id)
  )
  or public.is_family_for_current_class(school_id,class_id)
);

create function public.save_timetable_period(p_school_id uuid,p_year_id uuid,p_class_id uuid,p_teacher_id uuid,
 p_day smallint,p_start integer,p_end integer,p_subject text,p_title text,p_room text,p_description text,
 p_id uuid default null,p_expected_updated_at timestamptz default null)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare result_id uuid;
begin
 if not public.is_school_admin(p_school_id) then raise exception 'Access denied' using errcode='42501'; end if;
 if not exists(select 1 from public.academic_years where school_id=p_school_id and id=p_year_id and is_current) then
  raise exception 'Academic year is not current' using errcode='22023'; end if;
 if not exists(select 1 from public.teacher_class_assignments a join public.school_staff s on s.school_id=a.school_id and s.id=a.staff_id
  where a.school_id=p_school_id and a.academic_year_id=p_year_id and a.class_id=p_class_id and a.staff_id=p_teacher_id and s.is_active and s.staff_role='teacher') then
  raise exception 'Teacher is not assigned to this class' using errcode='22023'; end if;
 if p_id is null then
  insert into public.school_timetable_periods(school_id,academic_year_id,class_id,teacher_id,day_of_week,start_minute,end_minute,subject,title,room,description)
  values(p_school_id,p_year_id,p_class_id,p_teacher_id,p_day,p_start,p_end,btrim(p_subject),btrim(p_title),btrim(coalesce(p_room,'')),btrim(coalesce(p_description,''))) returning id into result_id;
 else
  update public.school_timetable_periods set class_id=p_class_id,teacher_id=p_teacher_id,day_of_week=p_day,start_minute=p_start,end_minute=p_end,
   subject=btrim(p_subject),title=btrim(p_title),room=btrim(coalesce(p_room,'')),description=btrim(coalesce(p_description,'')),updated_at=clock_timestamp()
  where id=p_id and school_id=p_school_id and academic_year_id=p_year_id and updated_at=p_expected_updated_at returning id into result_id;
  if not found then raise exception 'Period changed or not found; refresh' using errcode='40001'; end if;
 end if;
 return result_id;
end; $$;
revoke all on function public.save_timetable_period(uuid,uuid,uuid,uuid,smallint,integer,integer,text,text,text,text,uuid,timestamptz) from public,anon;
grant execute on function public.save_timetable_period(uuid,uuid,uuid,uuid,smallint,integer,integer,text,text,text,text,uuid,timestamptz) to authenticated;

create function public.remove_timetable_period(p_school_id uuid,p_id uuid,p_expected_updated_at timestamptz)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not public.is_school_admin(p_school_id) then raise exception 'Access denied' using errcode='42501'; end if;
 delete from public.school_timetable_periods t where school_id=p_school_id and t.id=p_id and updated_at=p_expected_updated_at
 and exists(select 1 from public.academic_years y where y.school_id=t.school_id and y.id=t.academic_year_id and y.is_current);
 return found;
end; $$;
revoke all on function public.remove_timetable_period(uuid,uuid,timestamptz) from public,anon;
grant execute on function public.remove_timetable_period(uuid,uuid,timestamptz) to authenticated;

-- Parents receive only their own current children and basic class labels.
create function public.get_my_family_children()
returns table(student_id uuid,enrollment_id uuid,school_id uuid,academic_year_id uuid,class_id uuid,class_name text,pupil_name text,roll_number text)
language sql stable security definer set search_path=public,pg_temp as $$
 select s.id,e.id,e.school_id,e.academic_year_id,e.class_id,c.name,s.full_name,e.roll_number
 from public.student_enrollments e
 join public.students s on s.school_id=e.school_id and s.id=e.student_id
 join public.classes c on c.school_id=e.school_id and c.id=e.class_id
 join public.academic_years y on y.school_id=e.school_id and y.id=e.academic_year_id
 where public.current_active_family_id() is not null and public.is_verified_family_for_student(s.school_id,s.id)
 and y.is_current and s.status='active' and e.status='active'
 and e.enrolled_at<=(now() at time zone 'Asia/Kolkata')::date
 and (e.ended_at is null or e.ended_at>=(now() at time zone 'Asia/Kolkata')::date)
 order by s.full_name,e.id;
$$;
revoke all on function public.get_my_family_children() from public,anon;
grant execute on function public.get_my_family_children() to authenticated;

create function public.get_my_child_attendance(p_enrollment_id uuid)
returns table(attendance_date date,status text)
language sql stable security definer set search_path=public,pg_temp as $$
 select a.attendance_date,a.status from public.pupil_attendance a
 join public.get_my_family_children() c on c.school_id=a.school_id and c.enrollment_id=a.enrollment_id
 where a.enrollment_id=p_enrollment_id
 order by a.attendance_date desc limit 366;
$$;
revoke all on function public.get_my_child_attendance(uuid) from public,anon;
grant execute on function public.get_my_child_attendance(uuid) to authenticated;
commit;
