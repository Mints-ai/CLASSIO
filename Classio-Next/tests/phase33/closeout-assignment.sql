-- Run only in the verified classio-dev SQL Editor.
-- PRE-CLEANUP: run only this first block. Save the assignment rows for comparison.
-- Expect one matching non-primary row and zero T08 rows. Other assignment rows,
-- if present, must be identical after cleanup.
select a.id, a.school_id, a.academic_year_id, a.class_id, a.staff_id, a.is_primary, a.assigned_at
from public.teacher_class_assignments a
where a.id = '2f6c0722-667d-41c4-9f77-21572dc74026'
   or (a.school_id = 'aaaaaaaa-0000-0000-0000-000000000001'
       and (a.class_id = 'ac202600-0000-0000-0000-000000000001'
            or a.staff_id = '26d26ac5-45f0-43f3-a670-98ae555791df'))
order by a.id;

select s.code, s.status as school_status, st.staff_role,
       st.is_active as staff_active, p.status as profile_status
from public.schools s
join public.school_staff st on st.school_id = s.id
join public.user_profiles p on (p.school_id, p.id, p.role) = (st.school_id, st.user_id, st.staff_role)
where s.id = 'aaaaaaaa-0000-0000-0000-000000000001'
  and st.id in ('26d26ac5-45f0-43f3-a670-98ae555791df', 'b0074fb2-7033-4be0-a209-ca4a5000ec86')
order by st.staff_role;

select id, school_id, status
from public.families
where id in ('22a0eb39-446b-443f-8334-1c0fd706317d', 'b3f5fcab-a365-44e0-9d19-6430b87cab06');

-- MUTATION: after explicit approval, copy BEGIN through COMMIT into a separate
-- query tab without the surrounding comment markers.
/*
begin;
set local lock_timeout = '5s';

do $$
declare
  v_assignment constant uuid := '2f6c0722-667d-41c4-9f77-21572dc74026';
  v_school constant uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  v_year constant uuid := 'aa202600-0000-0000-0000-000000000002';
  v_class constant uuid := 'ac202600-0000-0000-0000-000000000001';
  v_staff constant uuid := '26d26ac5-45f0-43f3-a670-98ae555791df';
  v_rows integer;
begin
  delete from public.teacher_class_assignments a
  using public.schools s, public.classes c, public.school_staff st
  where a.id = v_assignment and a.school_id = v_school
    and a.academic_year_id = v_year and a.class_id = v_class
    and a.staff_id = v_staff and a.is_primary = false
    and s.id = a.school_id and s.code = 'SUNRISE-01'
    and (c.school_id, c.academic_year_id, c.id) =
        (a.school_id, a.academic_year_id, a.class_id)
    and c.grade_code = '4A'
    and (st.school_id, st.id) = (a.school_id, a.staff_id)
    and st.staff_role = 'teacher'
    and st.user_id = '42b2f5db-a153-4fc1-b2cf-3980c8b6c52e';

  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Expected exactly one Phase 3.3 assignment to be removed, got %', v_rows;
  end if;
end $$;

commit;
*/

-- POST-CLEANUP: run independently after commit. Expect zero.
select count(*) as remaining_temporary_assignment
from public.teacher_class_assignments
where id = '2f6c0722-667d-41c4-9f77-21572dc74026';

-- Repeat all three pre-cleanup SELECTs. The one assignment UUID should be the
-- only difference. Both profiles and staff rows and the school should be active.
