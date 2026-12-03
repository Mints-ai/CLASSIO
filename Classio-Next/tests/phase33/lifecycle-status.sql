-- classio-dev only. Review the output with action 'verify' before any mutation.
-- For each case prepare separate copies with 'apply' and 'restore'.
-- Cases: teacher-staff, admin-staff, teacher-profile, admin-profile, school.
begin;
set local lock_timeout = '5s';

do $$
declare
  v_case constant text := 'teacher-staff';
  v_action constant text := 'verify'; -- verify | apply | restore
  v_school constant uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  v_year constant uuid := 'aa202600-0000-0000-0000-000000000002';
  v_class constant uuid := 'ac202600-0000-0000-0000-000000000001';
  v_assignment constant uuid := '2f6c0722-667d-41c4-9f77-21572dc74026';
  v_teacher_staff constant uuid := '26d26ac5-45f0-43f3-a670-98ae555791df';
  v_teacher_user constant uuid := '42b2f5db-a153-4fc1-b2cf-3980c8b6c52e';
  v_admin_staff constant uuid := 'b0074fb2-7033-4be0-a209-ca4a5000ec86';
  v_admin_user constant uuid := '42f6fd3d-6e21-4f30-836c-0f81d2385f45';
  v_staff uuid;
  v_user uuid;
  v_is_restore boolean := v_action = 'restore';
  v_school_before text := case when v_is_restore and v_case = 'school' then 'suspended' else 'active' end;
  v_account record;
  v_rows integer;
begin
  if v_case not in ('teacher-staff', 'admin-staff', 'teacher-profile', 'admin-profile', 'school')
     or v_action not in ('verify', 'apply', 'restore') then
    raise exception 'Unknown lifecycle case or action';
  end if;
  if v_action = 'verify' then return; end if;

  perform 1 from public.schools
  where id = v_school and code = 'SUNRISE-01'
  for update;
  if not found then raise exception 'Sunrise school fixture missing'; end if;

  perform 1 from public.schools where id = v_school and status = v_school_before;
  if not found then raise exception 'School original status does not match'; end if;

  perform 1 from public.teacher_class_assignments
  where id = v_assignment and school_id = v_school and academic_year_id = v_year
    and class_id = v_class and staff_id = v_teacher_staff and is_primary = false
  for share;
  if not found then raise exception 'Temporary Class 4A assignment missing or changed'; end if;

  for v_account in
    select * from (values
      ('teacher', v_teacher_staff, v_teacher_user, 'teacher', 'dev.teacher@sunrise.example.edu'),
      ('admin', v_admin_staff, v_admin_user, 'school_admin', 'dev.admin@sunrise.example.edu')
    ) as a(label, staff_id, user_id, role, email)
  loop
    perform 1
    from public.school_staff st
    join public.user_profiles p
      on (p.school_id, p.id, p.role) = (st.school_id, st.user_id, st.staff_role)
    where st.school_id = v_school and st.id = v_account.staff_id
      and st.user_id = v_account.user_id and st.staff_role = v_account.role
      and p.email = v_account.email
      and st.is_active = (not (v_is_restore and v_case = (v_account.label || '-staff')))
      and p.status = case when v_is_restore and v_case = (v_account.label || '-profile')
                         then 'disabled' else 'active' end
    for update of st, p;
    if not found then
      raise exception 'Original staff/profile state does not match for %', v_account.label;
    end if;
    if v_case in (v_account.label || '-staff', v_account.label || '-profile') then
      v_staff := v_account.staff_id;
      v_user := v_account.user_id;
    end if;
  end loop;

  if v_case in ('teacher-staff', 'admin-staff') then
    update public.school_staff set is_active = v_is_restore
    where school_id = v_school and id = v_staff and user_id = v_user
      and is_active = (not v_is_restore);
  elsif v_case in ('teacher-profile', 'admin-profile') then
    update public.user_profiles set status = case when v_is_restore then 'active' else 'disabled' end
    where school_id = v_school and id = v_user
      and status = case when v_is_restore then 'disabled' else 'active' end;
  else
    update public.schools set status = case when v_is_restore then 'active' else 'suspended' end
    where id = v_school and code = 'SUNRISE-01' and status = v_school_before;
  end if;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then raise exception 'Expected exactly one changed lifecycle row'; end if;
end $$;

commit;

select s.id as school_id, s.status as school_status,
       st.id as staff_id, st.staff_role, st.is_active as staff_active,
       p.id as profile_id, p.status as profile_status,
       exists (
         select 1 from public.teacher_class_assignments a
         where a.id = '2f6c0722-667d-41c4-9f77-21572dc74026'
           and a.school_id = s.id
           and a.academic_year_id = 'aa202600-0000-0000-0000-000000000002'
           and a.class_id = 'ac202600-0000-0000-0000-000000000001'
           and a.staff_id = '26d26ac5-45f0-43f3-a670-98ae555791df'
           and a.is_primary = false
       ) as temporary_assignment_preserved
from public.schools s
join public.school_staff st on st.school_id = s.id
join public.user_profiles p
  on (p.school_id, p.id, p.role) = (st.school_id, st.user_id, st.staff_role)
where s.id = 'aaaaaaaa-0000-0000-0000-000000000001' and s.code = 'SUNRISE-01'
  and (st.id, p.id) in (
    ('26d26ac5-45f0-43f3-a670-98ae555791df'::uuid, '42b2f5db-a153-4fc1-b2cf-3980c8b6c52e'::uuid),
    ('b0074fb2-7033-4be0-a209-ca4a5000ec86'::uuid, '42f6fd3d-6e21-4f30-836c-0f81d2385f45'::uuid)
  )
order by st.staff_role;
