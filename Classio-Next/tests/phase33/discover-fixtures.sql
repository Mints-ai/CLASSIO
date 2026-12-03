-- Run only in the verified classio-dev SQL Editor. This query produces fixture
-- evidence, not evidence of authorization as an authenticated user.
with
  schools as (
    select id, code, status from public.schools
    where code in ('SUNRISE-01', 'OAKRIDGE-02')
  ),
  staff as (
    select st.id, st.school_id, st.user_id, st.staff_role, st.is_active,
           p.status as profile_status,
           case p.email when 'dev.admin@sunrise.example.edu' then 'admin'
                        when 'dev.teacher@sunrise.example.edu' then 'teacher' end as dev_role
    from public.school_staff st
    join schools s on s.id = st.school_id
    join public.user_profiles p
      on (p.school_id, p.id, p.role) = (st.school_id, st.user_id, st.staff_role)
    where (s.code = 'SUNRISE-01' and p.email in
           ('dev.admin@sunrise.example.edu', 'dev.teacher@sunrise.example.edu'))
       or (s.code = 'OAKRIDGE-02' and st.id in
           ('b1111111-0000-0000-0000-000000000001', 'b1111111-0000-0000-0000-000000000002'))
  ),
  years as (
    select y.id, y.school_id, y.name, y.is_current
    from public.academic_years y join schools s on s.id = y.school_id
  ),
  classes as (
    select c.id, c.school_id, c.academic_year_id, c.grade_code
    from public.classes c join schools s on s.id = c.school_id
  ),
  -- Use only known synthetic seed IDs. If the seed differs, replace the listed
  -- IDs with independently confirmed synthetic IDs before running the query.
  students as (
    select p.id, p.school_id, p.status from public.students p
    join schools s on s.id = p.school_id
    where p.id in ('51111111-0000-0000-0000-000000000001',
                   '51111111-0000-0000-0000-000000000002',
                   '51111111-0000-0000-0000-000000000003',
                   '52222222-0000-0000-0000-000000000001')
  ),
  families as (
    select f.id, f.school_id, f.status from public.families f
    join schools s on s.id = f.school_id
    where f.id in ('f1111111-0000-0000-0000-000000000001',
                   'f1111111-0000-0000-0000-000000000002',
                   'f1111111-0000-0000-0000-000000000003',
                   'f2222222-0000-0000-0000-000000000001')
  ),
  assignments as (
    select a.id, a.school_id, a.academic_year_id, a.class_id, a.staff_id, a.is_primary
    from public.teacher_class_assignments a
    join staff st on (st.school_id, st.id) = (a.school_id, a.staff_id)
  ),
  enrollments as (
    select e.id, e.school_id, e.academic_year_id, e.class_id, e.student_id, e.status,
           y.is_current and e.status = 'active' and p.status = 'active'
             and current_date >= e.enrolled_at
             and (e.ended_at is null or e.ended_at >= current_date) as current_candidate,
           exists (select 1 from assignments a join staff st on st.id = a.staff_id
                   where st.dev_role = 'teacher' and a.class_id = e.class_id) as teacher_assigned
    from public.student_enrollments e
    join students p on (p.school_id, p.id) = (e.school_id, e.student_id)
    join years y on (y.school_id, y.id) = (e.school_id, e.academic_year_id)
  ),
  invitations as (
    select i.id, i.school_id from public.family_invitations i
    join families f on (f.school_id, f.id) = (i.school_id, i.family_id)
  ),
  devices as (
    select d.id, d.school_id from public.family_devices d
    join families f on (f.school_id, f.id) = (d.school_id, d.family_id)
  )
select jsonb_build_object(
  'schools', coalesce((select jsonb_agg(s order by s.id) from schools s), '[]'),
  'staff', coalesce((select jsonb_agg(s order by s.id) from staff s), '[]'),
  'years', coalesce((select jsonb_agg(y order by y.id) from years y), '[]'),
  'classes', coalesce((select jsonb_agg(c order by c.id) from classes c), '[]'),
  'students', coalesce((select jsonb_agg(p order by p.id) from students p), '[]'),
  'families', coalesce((select jsonb_agg(f order by f.id) from families f), '[]'),
  'assignments', coalesce((select jsonb_agg(a order by a.id) from assignments a), '[]'),
  'enrollments', coalesce((select jsonb_agg(e order by e.id) from enrollments e), '[]'),
  'invitations', coalesce((select jsonb_agg(i order by i.id) from invitations i), '[]'),
  'devices', coalesce((select jsonb_agg(d order by d.id) from devices d), '[]')
) as phase33_fixtures;
