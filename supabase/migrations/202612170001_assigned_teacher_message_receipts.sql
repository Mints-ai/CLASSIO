begin;

-- Apply assignment checks even to family-initiated threads. Existing read,
-- open and send policies already call this relationship predicate.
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
    join public.teacher_class_assignments a
      on a.school_id = e.school_id and a.class_id = e.class_id
      and a.academic_year_id = e.academic_year_id and a.staff_id = p_teacher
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
    and public.family_teacher_relationship_valid(c.school_id, c.enrollment_id, public.current_active_family_id(), t.id)
  order by t.full_name, t.id;
end;
$$;


alter table public.family_teacher_messages add column delivered_at timestamptz;

-- Acknowledge only messages actually fetched by the other participant.
create function public.acknowledge_family_messages(
  p_school_id uuid, p_thread_id uuid, p_message_ids uuid[]
) returns integer
language plpgsql security definer set search_path = public, pg_temp
as $$
declare updated integer;
begin
  if not public.can_access_family_teacher_thread(p_school_id, p_thread_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if cardinality(p_message_ids) > 200 then
    raise exception 'Too many messages' using errcode = '22023';
  end if;
  update public.family_teacher_messages
  set delivered_at = statement_timestamp()
  where school_id = p_school_id and thread_id = p_thread_id
    and id = any(p_message_ids) and delivered_at is null
    and sender_user_id <> auth.uid()
    and sender_role = case when public.current_active_family_id() is null then 'family' else 'teacher' end;
  get diagnostics updated = row_count;
  return updated;
end;
$$;
revoke all on function public.acknowledge_family_messages(uuid,uuid,uuid[]) from public, anon;
grant execute on function public.acknowledge_family_messages(uuid,uuid,uuid[]) to authenticated;

commit;
