-- ============================================================================
-- CLASSIO DB Test 11: Staff Provisioning, Class Assignments, Transfers & Rollover
-- ============================================================================
-- Run in an isolated synthetic seeded database after migrations through
-- 202612090002. Entire test transaction is rolled back.
-- ============================================================================

begin;

do $$ begin if to_regclass('public.deployment_settings') is not null then update public.deployment_settings set bool_value = false where key = 'staff_only_pilot'; end if; end $$;

set local search_path = public, auth, extensions, pg_temp;

-- Pre-seed an unlinked Auth account for a new Sunrise teacher
insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role)
values (
  '10000000-0000-0000-0000-000000000099',
  'new.teacher@sunrise.example.edu',
  now(),
  '{"provider":"email"}',
  '{}',
  'authenticated',
  'authenticated'
);

-- ----------------------------------------------------------------------------
-- PART A: Phase 2 - Authorization boundaries, provisioning, linking, assignments
-- ----------------------------------------------------------------------------

-- A1. AAL1 Admin & Teacher & Cross-school Admin MUST be denied (42501)
set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';
do $$
declare v_blocked boolean := false;
begin
  begin
    perform * from public.admin_provision_staff('aaaaaaaa-0000-0000-0000-000000000001', 'new.teacher@sunrise.example.edu', 'Ms. Sunita Das', 'teacher', 'Class 4B Teacher');
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'AAL1 admin provisioned staff'; end if;
end $$;

set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
do $$
declare v_blocked boolean := false;
begin
  begin
    perform public.admin_assign_teacher_class('aaaaaaaa-0000-0000-0000-000000000001', 'aa202600-0000-0000-0000-000000000002', 'ac202600-0000-0000-0000-000000000002', 'a1111111-0000-0000-0000-000000000002', false);
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Teacher assigned class'; end if;
end $$;

-- Oakridge AAL2 admin cannot manage Sunrise staff or assignments
set local request.jwt.claims to '{"sub":"20000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
declare v_blocked boolean := false;
begin
  begin
    perform * from public.admin_provision_staff('aaaaaaaa-0000-0000-0000-000000000001', 'cross@sunrise.example.edu', 'Cross School', 'teacher', '');
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Cross-school admin provisioned staff'; end if;
end $$;

-- A2. Sunrise AAL2 Admin provisions new teacher unlinked (direct linking rejected),
-- retries idempotently, and activates login only via verified staff invitation redemption
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  y uuid := 'aa202600-0000-0000-0000-000000000002';
  c_4a uuid := 'ac202600-0000-0000-0000-000000000001';
  c_4b uuid;
  r1 record;
  r2 record;
  a1 uuid;
  a2 uuid;
  v_blocked boolean := false;
begin
  -- Passing p_user_id directly must be rejected (42501)
  begin
    perform * from public.admin_provision_staff(
      s, 'New.Teacher@Sunrise.Example.Edu', 'Ms. Sunita Das', 'teacher', 'Class 4B Teacher',
      '10000000-0000-0000-0000-000000000099'::uuid
    );
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'admin_provision_staff accepted direct p_user_id bypass'; end if;

  -- Provisioning with matching confirmed auth.users email STILL leaves staff unlinked until invite redemption
  select * into strict r1 from public.admin_provision_staff(s, 'New.Teacher@Sunrise.Example.Edu', 'Ms. Sunita Das', 'teacher', 'Class 4B Teacher');
  if r1.linked or r1.user_id is not null then
    raise exception 'Expected new teacher to stay unlinked until verified invitation acceptance';
  end if;

  -- Retry provisioning with same email must return same staff_id and create NO duplicate
  select * into strict r2 from public.admin_provision_staff(s, 'new.teacher@sunrise.example.edu', 'Ms. Sunita Das', 'teacher', 'Class 4B Lead');
  if r2.staff_id <> r1.staff_id then
    raise exception 'Provisioning retry created duplicate staff row';
  end if;
  if (select count(*) from public.school_staff where school_id = s and lower(email) = 'new.teacher@sunrise.example.edu') <> 1 then
    raise exception 'Duplicate staff row found after retry';
  end if;

  -- Issue verified staff invitation for redemption
  perform public.admin_issue_staff_invitation(
    s, r1.staff_id, encode(digest(convert_to(repeat('e', 64), 'utf8'), 'sha256'), 'hex'), 48
  );

  -- Cannot deactivate self
  v_blocked := false;
  begin
    perform public.admin_set_staff_active(s, 'a1111111-0000-0000-0000-000000000001', false);
  exception when invalid_parameter_value then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Admin deactivated self'; end if;

  -- Create Class 4B in current year and assign new teacher
  c_4b := public.admin_create_class(s, y, '4B', 'Class 4B', 'Science & Maths');
  a1 := public.admin_assign_teacher_class(s, y, c_4a, r1.staff_id, false);
  a2 := public.admin_assign_teacher_class(s, y, c_4a, r1.staff_id, true);
  if a1 <> a2 then
    raise exception 'Retrying class assignment created duplicate';
  end if;

  perform set_config('classio_test.new_teacher_staff', r1.staff_id::text, true);
  perform set_config('classio_test.class_4b', c_4b::text, true);
end $$;

-- A3. Confirmed teacher activates via verified invite redemption -> sees assigned Class 4A roster, NOT Oakridge
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000099","role":"authenticated","aal":"aal1"}';
do $$
declare
  v_res jsonb;
begin
  v_res := public.redeem_staff_invitation(repeat('e', 64));
  if (v_res ->> 'status') <> 'active' or (v_res ->> 'staff_role') <> 'teacher' then
    raise exception 'Verified staff invitation redemption failed: %', v_res;
  end if;
  if (select count(*) from public.students) <> 2 then
    raise exception 'Newly assigned teacher did not see Class 4A roster (2 pupils)';
  end if;
  if exists (select 1 from public.students where school_id <> 'aaaaaaaa-0000-0000-0000-000000000001') then
    raise exception 'Another school roster was accessible';
  end if;
end $$;

-- A4. Admin removes assignment -> teacher immediately loses access to Class 4A roster
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  y uuid := 'aa202600-0000-0000-0000-000000000002';
  c_4a uuid := 'ac202600-0000-0000-0000-000000000001';
  c_4b uuid := current_setting('classio_test.class_4b')::uuid;
  t_new uuid := current_setting('classio_test.new_teacher_staff')::uuid;
begin
  if not public.admin_remove_teacher_class(s, y, c_4a, t_new) then
    raise exception 'Expected assignment removal to return true';
  end if;
  -- Re-assign to Class 4B for transfer test below, then test 4A is gone
  perform public.admin_assign_teacher_class(s, y, c_4b, t_new, true);
end $$;

set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000099","role":"authenticated","aal":"aal1"}';
do $$
begin
  if exists (select 1 from public.students) then
    raise exception 'Teacher retained access to Class 4A roster after assignment removal';
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- PART B: Phase 3 - Transfers, Rollover, Idempotency & Historical Access
-- ----------------------------------------------------------------------------

-- B1. Admin records attendance, fee charge/payment, and assessment on Anaya's Class 4A enrolment (E1)
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  y_2026 uuid := 'aa202600-0000-0000-0000-000000000002';
  c_4a uuid := 'ac202600-0000-0000-0000-000000000001';
  c_4b uuid := current_setting('classio_test.class_4b')::uuid;
  e1 uuid;
  e2 uuid;
  e2_retry uuid;
  charge_e1 uuid;
  assess_e1 uuid;
  req_transfer uuid := gen_random_uuid();
  today date := (now() at time zone 'Asia/Kolkata')::date;
  v_blocked boolean := false;
begin
  select id into strict e1 from public.student_enrollments
  where school_id = s and student_id = '51111111-0000-0000-0000-000000000001' and academic_year_id = y_2026 and status = 'active';

  perform public.record_pupil_attendance(s, e1, 'present');
  charge_e1 := public.create_fee_charge_idempotent(s, e1, 'Term 1 Fee', today, 50000, gen_random_uuid());
  assess_e1 := public.save_assessment_result(s, e1, 'Maths', 'Midterm 4A', today, 88, 100);

  -- Future effective date must fail
  begin
    perform public.admin_transfer_enrollment(s, e1, c_4b, '12', today + 1, gen_random_uuid(), 'Future');
  exception when invalid_parameter_value then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Future-dated transfer accepted'; end if;

  -- Execute transfer E1 (Class 4A) -> E2 (Class 4B) and retry with same request_id
  e2 := public.admin_transfer_enrollment(s, e1, c_4b, '12', today, req_transfer, 'Section rebalance', false);
  e2_retry := public.admin_transfer_enrollment(s, e1, c_4b, '12', today, req_transfer, 'Section rebalance', false);
  if e2 is distinct from e2_retry then
    raise exception 'Transfer retry returned a different enrolment ID';
  end if;
  if (select count(*) from public.student_enrollments where school_id = s and student_id = '51111111-0000-0000-0000-000000000001' and academic_year_id = y_2026 and status = 'active') <> 1 then
    raise exception 'Expected exactly 1 active enrolment in year after transfer';
  end if;

  -- Stale transfer with NEW request_id against already-transferred E1 must fail (40001)
  v_blocked := false;
  begin
    perform public.admin_transfer_enrollment(s, e1, c_4b, '13', today, gen_random_uuid(), 'Stale');
  exception when serialization_failure then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Stale transfer against closed E1 succeeded'; end if;

  -- Verify E1 preserved with status 'transferred' and old attendance/fee/assessment still point to E1 (Class 4A)
  if not exists (select 1 from public.student_enrollments where id = e1 and class_id = c_4a and status = 'transferred' and ended_at is not null) then
    raise exception 'Old enrolment E1 was not closed cleanly in Class 4A';
  end if;
  if not exists (select 1 from public.fee_charges where id = charge_e1 and enrollment_id = e1)
     or not exists (select 1 from public.assessment_results where id = assess_e1 and enrollment_id = e1)
     or not exists (select 1 from public.pupil_attendance where enrollment_id = e1 and status = 'present') then
    raise exception 'Historical records were detached from E1';
  end if;

  -- Timetable period on Class 4B so family timetable check reflects new class
  perform public.save_timetable_period(s, y_2026, c_4b, current_setting('classio_test.new_teacher_staff')::uuid, 1::smallint, 540, 600, 'Science', 'Forces', 'Lab 1', '');

  perform set_config('classio_test.e1', e1::text, true);
  perform set_config('classio_test.e2', e2::text, true);
  perform set_config('classio_test.charge_e1', charge_e1::text, true);
end $$;

-- B2. Former Class 4A teacher (Meera) immediately loses operational access to Anaya / E1
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  e1 uuid := current_setting('classio_test.e1')::uuid;
  e2 uuid := current_setting('classio_test.e2')::uuid;
  v_blocked boolean := false;
begin
  if exists (select 1 from public.students where id = '51111111-0000-0000-0000-000000000001') then
    raise exception 'Former Class 4A teacher still sees transferred student Anaya';
  end if;
  if exists (select 1 from public.student_enrollments where id = e1) then
    raise exception 'Former teacher still sees transferred enrolment E1';
  end if;
  if exists (select 1 from public.assessment_results where enrollment_id = e1) then
    raise exception 'Former teacher still reads assessment_results on transferred E1';
  end if;
  begin
    perform public.record_pupil_attendance(s, e1, 'absent');
  exception when invalid_parameter_value or insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Former teacher wrote attendance on closed E1'; end if;

  v_blocked := false;
  begin
    perform public.save_assessment_result(s, e2, 'Maths', 'Unauthorized', current_date, 50, 100);
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Former teacher wrote assessment on new class E2'; end if;
end $$;

-- B3. New Class 4B teacher sees Anaya on roster and can write new records on E2
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000099","role":"authenticated","aal":"aal1"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  e2 uuid := current_setting('classio_test.e2')::uuid;
begin
  if not exists (select 1 from public.students where id = '51111111-0000-0000-0000-000000000001') then
    raise exception 'New Class 4B teacher does not see transferred student Anaya';
  end if;
  perform public.save_assessment_result(s, e2, 'Science', 'Lab Check', current_date, 92, 100);
end $$;

-- B4. Family views reflect new Class 4B enrolment (E2) AND preserve read access to E1 history
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}';
do $$
declare
  e1 uuid := current_setting('classio_test.e1')::uuid;
  e2 uuid := current_setting('classio_test.e2')::uuid;
  c_4b uuid := current_setting('classio_test.class_4b')::uuid;
begin
  if not exists (select 1 from public.get_my_family_children() where student_id = '51111111-0000-0000-0000-000000000001' and enrollment_id = e2 and class_id = c_4b) then
    raise exception 'Family current view did not reflect transferred Class 4B enrolment';
  end if;
  if not exists (select 1 from public.school_timetable_periods where class_id = c_4b and subject = 'Science') then
    raise exception 'Family timetable did not reflect new Class 4B period';
  end if;
  if not exists (select 1 from public.get_my_child_fees(e1) where label = 'Term 1 Fee' and amount_paise = 50000) then
    raise exception 'Family lost access to prior enrolment E1 fee history';
  end if;
  if not exists (select 1 from public.get_my_child_progress(e1) where assessment = 'Midterm 4A' and score = 88) then
    raise exception 'Family lost access to prior enrolment E1 assessment history';
  end if;
  if not exists (select 1 from public.get_my_child_attendance(e1) where status = 'present') then
    raise exception 'Family lost access to prior enrolment E1 attendance history';
  end if;
  if not exists (select 1 from public.get_my_child_progress(e2) where assessment = 'Lab Check' and score = 92) then
    raise exception 'Family missing new enrolment E2 assessment';
  end if;
  if (select count(*) from public.get_my_family_enrollment_history() where student_id = '51111111-0000-0000-0000-000000000001') < 3 then
    raise exception 'Expected 2025-26, 2026-27 Class 4A, and 2026-27 Class 4B in family history';
  end if;
end $$;

-- B5. Academic-Year Rollover: Create 2027-2028, promote Anaya (E2 -> E3), switch current year
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  e2 uuid := current_setting('classio_test.e2')::uuid;
  y_2027 uuid;
  c_5a uuid;
  e3 uuid;
  e3_retry uuid;
  req_promo uuid := gen_random_uuid();
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  y_2027 := public.admin_create_academic_year(s, '2027-2028', '2027-06-01', '2028-04-30', false);
  c_5a := public.admin_create_class(s, y_2027, '5A', 'Class 5A', 'Upper Primary');
  e3 := public.admin_promote_enrollment(s, e2, y_2027, c_5a, '02', today, req_promo, 'Annual promotion');
  e3_retry := public.admin_promote_enrollment(s, e2, y_2027, c_5a, '02', today, req_promo, 'Annual promotion');
  if e3 is distinct from e3_retry then
    raise exception 'Promotion retry created duplicate enrolment';
  end if;
  perform public.admin_set_current_academic_year(s, y_2027);
  if not exists (select 1 from public.student_enrollments where id = e2 and status = 'promoted') then
    raise exception 'Prior enrolment E2 not marked promoted';
  end if;

  -- Admin can still record payment against old E1 fee charge after rollover!
  perform public.record_fee_payment(s, current_setting('classio_test.charge_e1')::uuid, 50000, today, 'upi', 'ROLLOVER-PAID', gen_random_uuid());

  perform set_config('classio_test.e3', e3::text, true);
  perform set_config('classio_test.c_5a', c_5a::text, true);
end $$;

-- Family current view now shows Class 5A (E3) AND E1 fee payment shows paid in history
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}';
do $$
declare
  e1 uuid := current_setting('classio_test.e1')::uuid;
  e3 uuid := current_setting('classio_test.e3')::uuid;
  c_5a uuid := current_setting('classio_test.c_5a')::uuid;
begin
  if not exists (select 1 from public.get_my_family_children() where enrollment_id = e3 and class_id = c_5a) then
    raise exception 'Family current view did not reflect promoted Class 5A enrolment after year rollover';
  end if;
  if not exists (select 1 from public.get_my_child_fees(e1) where label = 'Term 1 Fee' and paid_paise = 50000) then
    raise exception 'Family history did not show settled E1 fee payment after rollover';
  end if;
end $$;

-- Deactivating the new teacher immediately removes their operational access
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
begin
  perform public.admin_set_staff_active('aaaaaaaa-0000-0000-0000-000000000001', current_setting('classio_test.new_teacher_staff')::uuid, false);
end $$;

set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000099","role":"authenticated","aal":"aal1"}';
do $$
begin
  if exists (select 1 from public.classes) then
    raise exception 'Deactivated teacher still read classes';
  end if;
end $$;

rollback;
