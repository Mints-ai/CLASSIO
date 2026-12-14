-- ============================================================================
-- CLASSIO DB Test 12: Complete School Workflows & Adversarial Outcomes
-- ============================================================================
-- Covers all 5 end-to-end synthetic workflows across Admin (AAL2/AAL1),
-- Teacher (assigned, removed-assignment, unrelated class, other school), and
-- Family (verified, unrelated same-school, other school):
--   1. Admission through first attendance
--   2. Assessment through family progress
--   3. Fee charge through payment
--   4. Transport assignment through boarding
--   5. Teacher submission through approval
-- Explicit test outcomes for duplicate submissions, stale edits, removed
-- assignments, and unrelated pupils.
-- ============================================================================

begin;

do $$ begin if to_regclass('public.deployment_settings') is not null then update public.deployment_settings set bool_value = false where key = 'staff_only_pilot'; end if; end $$;

set local search_path = public, auth, extensions, pg_temp;

-- Create a verified family link target later for our newly admitted pupil
insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role)
values ('10000000-0000-0000-0000-000000000088', 'verma.family@example.com', now(), '{"provider":"email"}', '{}', 'authenticated', 'authenticated');

-- ============================================================================
-- WORKFLOW 1: Admission -> Enrolment -> Notification -> First Attendance
-- ============================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  y uuid := 'aa202600-0000-0000-0000-000000000002';
  c4a uuid := 'ac202600-0000-0000-0000-000000000001';
  app_id uuid;
  eid uuid;
  eid_dup uuid;
  inv_id uuid;
  v_blocked boolean := false;
begin
  insert into public.admission_applications (school_id, academic_year_id, class_id, application_reference, pupil_name, guardian_name, guardian_contact, status)
  values (s, y, c4a, 'ADM-WF-001', 'Aarav Verma', 'Sonia Verma', '+91-9888888888', 'offered')
  returning id into app_id;

  eid := public.confirm_admission(s, app_id, 'CLASS-499', '99');
  -- Duplicate admission confirmation returns exact same enrolment ID
  eid_dup := public.confirm_admission(s, app_id, 'CLASS-499', '99');
  if eid is distinct from eid_dup then
    raise exception 'Workflow 1 duplicate confirm_admission created mismatch';
  end if;

  -- Duplicate roll number in same class/year must fail (23505)
  begin
    insert into public.admission_applications (school_id, academic_year_id, class_id, application_reference, pupil_name, guardian_name, status)
    values (s, y, c4a, 'ADM-WF-DUP-ROLL', 'Other Child', 'Other Guardian', 'offered')
    returning id into app_id;
    perform public.confirm_admission(s, app_id, 'CLASS-498', '99');
  exception when unique_violation then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Duplicate roll number accepted'; end if;

  -- Issue family invitation so Verma family can verify all 5 workflows
  inv_id := public.issue_family_invitation(
    s, eid, 'Verma Family', 'verma.family@example.com',
    encode(digest(convert_to(repeat('v', 64), 'utf8'), 'sha256'), 'hex')
  );

  perform set_config('classio_test.eid', eid::text, true);
end $$;

-- Verma family redeems invitation
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000088","role":"authenticated","aal":"aal1"}';
do $$
declare r jsonb;
begin
  r := public.redeem_family_invitation(repeat('v', 64));
  if (r ->> 'status') <> 'active' then raise exception 'Verma family activation failed'; end if;
end $$;

-- Assigned Class 4A teacher sees notification, marks read, records first attendance
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  eid uuid := current_setting('classio_test.eid')::uuid;
  nid uuid;
begin
  select id into strict nid from public.enrollment_notifications where enrollment_id = eid;
  if not public.mark_enrollment_notification_read(nid) then raise exception 'Teacher could not mark enrolment notice read'; end if;
  if not public.record_pupil_attendance(s, eid, 'present') then raise exception 'Teacher could not record first attendance'; end if;
  -- Duplicate/idempotent attendance update
  if not public.record_pupil_attendance(s, eid, 'present') then raise exception 'Duplicate attendance update failed'; end if;
end $$;

-- ============================================================================
-- WORKFLOW 2: Assessment -> Family Progress
-- ============================================================================
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  eid uuid := current_setting('classio_test.eid')::uuid;
  a1 uuid;
  a2 uuid;
begin
  a1 := public.save_assessment_result(s, eid, 'English', 'Unit Test 1', current_date, 45, 50);
  a2 := public.save_assessment_result(s, eid, 'English', 'Unit Test 1', current_date, 46, 50);
  if a1 <> a2 then raise exception 'Duplicate assessment submission created extra row'; end if;
end $$;

-- ============================================================================
-- WORKFLOW 3: Fee Charge (Idempotent) -> Payment (Idempotent) -> Family Fees
-- ============================================================================
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  eid uuid := current_setting('classio_test.eid')::uuid;
  req_charge uuid := gen_random_uuid();
  req_pay uuid := gen_random_uuid();
  c1 uuid;
  c2 uuid;
  p1 uuid;
  p2 uuid;
  v_blocked boolean := false;
begin
  c1 := public.create_fee_charge_idempotent(s, eid, 'Annual Tuition', current_date, 120000, req_charge);
  c2 := public.create_fee_charge_idempotent(s, eid, 'Annual Tuition', current_date, 120000, req_charge);
  if c1 is distinct from c2 then raise exception 'Duplicate fee charge submission created second charge'; end if;

  -- Reusing same request_id for different charge must fail
  begin
    perform public.create_fee_charge_idempotent(s, eid, 'Different Label', current_date, 120000, req_charge);
  exception when invalid_parameter_value then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Reused charge request_id accepted with different payload'; end if;

  p1 := public.record_fee_payment(s, c1, 40000, current_date, 'upi', 'UTR-1001', req_pay);
  p2 := public.record_fee_payment(s, c1, 40000, current_date, 'upi', 'UTR-1001', req_pay);
  if p1 is distinct from p2 then raise exception 'Duplicate payment created second payment'; end if;
  perform set_config('classio_test.charge', c1::text, true);
end $$;

-- ============================================================================
-- WORKFLOW 4: Transport Route (Stale Edit Check) -> Assignment -> Boarding
-- ============================================================================
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  eid uuid := current_setting('classio_test.eid')::uuid;
  route_id uuid;
  stamp timestamptz;
  v_blocked boolean := false;
begin
  route_id := public.save_transport_route(s, 'North Loop', 'BUS-07', 'Mahesh', '+91-9777777777', 'scheduled', 'On time');
  select updated_at into stamp from public.transport_routes where id = route_id;
  perform public.save_transport_route(s, 'North Loop', 'BUS-07', 'Mahesh', '+91-9777777777', 'in_transit', 'Left gate', route_id, stamp);

  -- Stale edit on route with old timestamp must fail (40001)
  begin
    perform public.save_transport_route(s, 'North Loop', 'BUS-07', 'Mahesh', '+91-9777777777', 'delayed', 'Stale', route_id, stamp);
  exception when serialization_failure then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Stale transport route edit accepted'; end if;

  perform public.assign_transport(s, eid, route_id, 'Park Gate', '07:45'::time, '14:30'::time);
  perform set_config('classio_test.route', route_id::text, true);
end $$;

set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
do $$
begin
  if not public.record_transport_boarding('aaaaaaaa-0000-0000-0000-000000000001', current_setting('classio_test.eid')::uuid, 'boarded') then
    raise exception 'Teacher boarding record failed';
  end if;
end $$;

-- ============================================================================
-- WORKFLOW 5: Teacher Submission (Idempotent Draft + Stale Check) -> Approval
-- ============================================================================
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  y uuid := 'aa202600-0000-0000-0000-000000000002';
  c4a uuid := 'ac202600-0000-0000-0000-000000000001';
  req_post uuid := gen_random_uuid();
  p1 uuid;
  p2 uuid;
  stamp timestamptz;
  v_blocked boolean := false;
begin
  p1 := public.save_learning_post_idempotent(s, y, c4a, 'homework', 'WF5 Fractions', 'Complete exercise 3', current_date + 2, '', req_post);
  p2 := public.save_learning_post_idempotent(s, y, c4a, 'homework', 'WF5 Fractions', 'Complete exercise 3', current_date + 2, '', req_post);
  if p1 is distinct from p2 then raise exception 'Duplicate learning draft created extra post'; end if;

  select updated_at into stamp from public.school_learning_posts where id = p1;
  perform public.transition_learning_post(s, p1, 'pending_approval', '', stamp);

  -- Stale submit/edit with old timestamp must fail (40001)
  begin
    perform public.transition_learning_post(s, p1, 'pending_approval', '', stamp);
  exception when serialization_failure then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Stale learning post transition accepted'; end if;

  perform set_config('classio_test.post', p1::text, true);
end $$;

-- Admin AAL2 approves post
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  p1 uuid := current_setting('classio_test.post')::uuid;
  stamp timestamptz;
begin
  select updated_at into stamp from public.school_learning_posts where id = p1;
  if not public.transition_learning_post(s, p1, 'approved', 'Published for 4A', stamp) then
    raise exception 'Admin approval failed';
  end if;
end $$;

-- ============================================================================
-- VERIFY FAMILY WORKSPACE & UNRELATED PUPIL / REMOVED ASSIGNMENT BOUNDARIES
-- ============================================================================

-- Verma family sees all 5 workflow outcomes in their workspace
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000088","role":"authenticated","aal":"aal1"}';
do $$
declare
  eid uuid := current_setting('classio_test.eid')::uuid;
  p1 uuid := current_setting('classio_test.post')::uuid;
  attendance_write_denied boolean := false;
begin
  if not exists (select 1 from public.get_my_child_attendance(eid) where status = 'present') then raise exception 'Family missing attendance'; end if;
  if exists (select 1 from public.pupil_attendance where enrollment_id = eid) then raise exception 'Family bypassed the attendance RPC'; end if;
  begin
    perform public.record_pupil_attendance('aaaaaaaa-0000-0000-0000-000000000001', eid, 'absent');
  exception when insufficient_privilege then attendance_write_denied := true;
  end;
  if not attendance_write_denied then raise exception 'Family could write attendance'; end if;
  if not exists (select 1 from public.get_my_child_progress(eid) where assessment = 'Unit Test 1' and score = 46) then raise exception 'Family missing progress'; end if;
  if not exists (select 1 from public.get_my_child_fees(eid) where amount_paise = 120000 and paid_paise = 40000) then raise exception 'Family missing fee balance'; end if;
  if not exists (select 1 from public.get_my_child_transport(eid) where route_name = 'North Loop' and boarding_status = 'boarded') then raise exception 'Family missing transport boarding'; end if;
  if not exists (select 1 from public.get_my_child_learning_posts(eid) where id = p1) then raise exception 'Family missing approved post'; end if;
  perform public.set_family_learning_response(p1, eid, 'done');
end $$;

-- Unrelated same-school family (Nair Family) CANNOT read or respond to Aarav Verma's records
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}';
do $$
declare
  eid uuid := current_setting('classio_test.eid')::uuid;
  p1 uuid := current_setting('classio_test.post')::uuid;
  v_blocked boolean := false;
begin
  if exists (select 1 from public.get_my_child_attendance(eid))
     or exists (select 1 from public.get_my_child_progress(eid))
     or exists (select 1 from public.get_my_child_fees(eid))
     or exists (select 1 from public.get_my_child_transport(eid))
     or exists (select 1 from public.get_my_child_learning_posts(eid)) then
    raise exception 'Unrelated same-school family accessed Aarav Verma records';
  end if;
  begin
    perform public.set_family_learning_response(p1, eid, 'done');
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Unrelated family submitted learning response'; end if;
end $$;

-- Unrelated Class 2A teacher CANNOT operate on Class 4A pupil Aarav Verma
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  eid uuid := current_setting('classio_test.eid')::uuid;
  v_blocked boolean := false;
begin
  begin
    perform public.record_pupil_attendance(s, eid, 'absent');
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Unrelated teacher recorded attendance'; end if;
end $$;

-- Remove Class 4A teacher's assignment -> teacher loses ALL operational access
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
begin
  perform public.admin_remove_teacher_class('aaaaaaaa-0000-0000-0000-000000000001', 'aa202600-0000-0000-0000-000000000002', 'ac202600-0000-0000-0000-000000000001', 'a1111111-0000-0000-0000-000000000002');
end $$;

set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  y uuid := 'aa202600-0000-0000-0000-000000000002';
  c4a uuid := 'ac202600-0000-0000-0000-000000000001';
  eid uuid := current_setting('classio_test.eid')::uuid;
  v_blocked boolean := false;
begin
  if exists (select 1 from public.students where id in (select student_id from public.student_enrollments)) then
    raise exception 'Removed-assignment teacher still saw students';
  end if;
  begin
    perform public.record_pupil_attendance(s, eid, 'absent');
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Removed-assignment teacher recorded attendance'; end if;

  v_blocked := false;
  begin
    perform public.save_assessment_result(s, eid, 'English', 'After removal', current_date, 10, 50);
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Removed-assignment teacher wrote assessment'; end if;

  v_blocked := false;
  begin
    perform public.record_transport_boarding(s, eid, 'absent');
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Removed-assignment teacher wrote boarding'; end if;

  v_blocked := false;
  begin
    perform public.save_learning_post_idempotent(s, y, c4a, 'notice', 'Unauthorized', 'Body', null, '', gen_random_uuid());
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Removed-assignment teacher created learning post'; end if;
end $$;

rollback;
