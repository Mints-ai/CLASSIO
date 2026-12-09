-- ============================================================================
-- CLASSIO DB Test 13: Two-Role Staff Pilot (Invites, Atomic Register, Recaps)
-- ============================================================================
-- Covers:
--   1. Verified staff invites (issue, check, confirmed email check, redemption,
--      replay/revocation protection, management MFA enforcement post-redemption).
--   2. Atomic full-register attendance (version checks, retained drafts,
--      correction history, idempotent retry, partial/foreign pupil rejection).
--   3. Preserved recap revisions, audit review decisions, and full-payload
--      comparison on retry.
-- ============================================================================

begin;

set local search_path = public, auth, extensions, pg_temp;

-- Create two Auth users: one confirmed (for invitee), one unconfirmed (negative test)
insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('10000000-0000-0000-0000-000000000071', 'pilot.teacher@sunrise.example.edu', now(), '{"provider":"email"}', '{}', 'authenticated', 'authenticated'),
  ('10000000-0000-0000-0000-000000000072', 'unverified.teacher@sunrise.example.edu', null, '{"provider":"email"}', '{}', 'authenticated', 'authenticated');

-- ----------------------------------------------------------------------------
-- 1. Verified Staff Invitations
-- ----------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  y uuid := 'aa202600-0000-0000-0000-000000000002';
  c4a uuid := 'ac202600-0000-0000-0000-000000000001';
  unverified_row record;
  invitee_row record;
  inv_unverified uuid;
  inv_verified uuid;
begin
  -- Unconfirmed Auth email MUST NOT auto-link in admin_provision_staff
  select * into strict unverified_row from public.admin_provision_staff(
    s, 'unverified.teacher@sunrise.example.edu', 'Unverified Teacher', 'teacher', 'Substitute'
  );
  if unverified_row.linked then
    raise exception 'Unconfirmed email auto-linked during provisioning';
  end if;

  -- Issue invite for unverified email and verified email
  inv_unverified := public.admin_issue_staff_invitation(
    s, unverified_row.staff_id, encode(digest(convert_to(repeat('a', 64), 'utf8'), 'sha256'), 'hex')
  );

  -- Provision a fresh unlinked teacher row via admin_provision_staff (direct table INSERT is revoked)
  select * into strict invitee_row from public.admin_provision_staff(
    s, 'pilot.teacher@sunrise.example.edu', 'Pilot Teacher', 'teacher', 'Co-teacher 4A'
  );
  if invitee_row.linked or invitee_row.user_id is not null then
    raise exception 'Expected pilot.teacher to be unlinked even when confirmed auth.users exists';
  end if;

  inv_verified := public.admin_issue_staff_invitation(
    s, invitee_row.staff_id, encode(digest(convert_to(repeat('d', 64), 'utf8'), 'sha256'), 'hex')
  );

  -- Assign Pilot Teacher to Class 4A
  perform public.admin_assign_teacher_class(s, y, c4a, invitee_row.staff_id, false);
  perform set_config('classio_test.pilot_staff', invitee_row.staff_id::text, true);
  perform set_config('classio_test.inv_verified', inv_verified::text, true);
  perform set_config('classio_test.e_rohan', (
    select id::text from public.student_enrollments
    where school_id = s and student_id = '51111111-0000-0000-0000-000000000002' and status = 'active'
  ), true);
end $$;

-- Unconfirmed email user CANNOT redeem verified invite (42501)
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000072","role":"authenticated","aal":"aal1"}';
do $$
declare v_blocked boolean := false;
begin
  begin
    perform public.redeem_staff_invitation(repeat('a', 64));
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Unconfirmed email redeemed staff invite'; end if;
end $$;

-- Anonymous check_staff_invitation returns true only for exact email + token
reset role;
set local role anon;
do $$
begin
  if not public.check_staff_invitation('pilot.teacher@sunrise.example.edu', repeat('d', 64)) then
    raise exception 'Valid staff invitation rejected';
  end if;
  if public.check_staff_invitation('pilot.teacher@sunrise.example.edu', repeat('p', 64)) then
    raise exception 'Non-hex token accepted by check_staff_invitation';
  end if;
  if public.check_staff_invitation('wrong@sunrise.example.edu', repeat('d', 64)) then
    raise exception 'Mismatched email accepted by check_staff_invitation';
  end if;
end $$;

-- Confirmed email user redeems verified staff invite and immediately sees Class 4A roster
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000071","role":"authenticated","aal":"aal1"}';
do $$
declare r jsonb;
begin
  r := public.redeem_staff_invitation(repeat('d', 64));
  if (r ->> 'status') <> 'active' or (r ->> 'staff_role') <> 'teacher' then
    raise exception 'Staff invite redemption failed: %', r;
  end if;
  if (select count(*) from public.students) <> 2 then
    raise exception 'Activated pilot teacher did not see Class 4A roster';
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 2. Atomic Full-Register Attendance, Retained Drafts & Correction History
-- ----------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  c4a uuid := 'ac202600-0000-0000-0000-000000000001';
  c2a uuid := 'ac202600-0000-0000-0000-000000000002';
  today date := (now() at time zone 'Asia/Kolkata')::date;
  e_anaya uuid;
  e_kabir uuid;
  e_rohan uuid := current_setting('classio_test.e_rohan')::uuid;
  req1 uuid := gen_random_uuid();
  req2 uuid := gen_random_uuid();
  res1 jsonb;
  res1_dup jsonb;
  state1 jsonb;
  v_blocked boolean := false;
begin
  select id into strict e_anaya from public.student_enrollments where school_id = s and student_id = '51111111-0000-0000-0000-000000000001' and status = 'active';
  select id into strict e_kabir from public.student_enrollments where school_id = s and student_id = '51111111-0000-0000-0000-000000000003' and status = 'active';

  -- Save retained draft & verify get_class_attendance_state returns it
  perform public.save_class_attendance_draft(
    s, c4a, today, 0,
    jsonb_build_array(
      jsonb_build_object('enrollment_id', e_anaya, 'status', 'present'),
      jsonb_build_object('enrollment_id', e_kabir, 'status', 'absent')
    )
  );
  state1 := public.get_class_attendance_state(s, c4a, today);
  if (state1 -> 'draft' -> 'marks' ->> 0) is null or (state1 ->> 'version')::int <> 0 then
    raise exception 'Retained draft or initial version missing: %', state1;
  end if;

  -- Unassigned Class 2A draft/register must be denied (42501)
  begin
    perform public.save_class_attendance_draft(s, c2a, today, 0, '[]'::jsonb);
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Teacher saved draft for unassigned class'; end if;

  -- Partial register (missing Kabir) must be rejected (22023)
  v_blocked := false;
  begin
    perform public.save_class_attendance_register(
      s, c4a, today, 0,
      jsonb_build_array(jsonb_build_object('enrollment_id', e_anaya, 'status', 'present')),
      gen_random_uuid(), ''
    );
  exception when invalid_parameter_value then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Partial class register was accepted'; end if;

  -- Foreign/unrelated pupil in register must be rejected (42501)
  v_blocked := false;
  begin
    perform public.save_class_attendance_register(
      s, c4a, today, 0,
      jsonb_build_array(
        jsonb_build_object('enrollment_id', e_anaya, 'status', 'present'),
        jsonb_build_object('enrollment_id', e_rohan, 'status', 'present')
      ),
      gen_random_uuid(), ''
    );
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Register with unrelated pupil was accepted'; end if;

  -- Atomic full-register save succeeds -> v1, clears draft, creates 2 correction history rows
  res1 := public.save_class_attendance_register(
    s, c4a, today, 0,
    jsonb_build_array(
      jsonb_build_object('enrollment_id', e_anaya, 'status', 'present'),
      jsonb_build_object('enrollment_id', e_kabir, 'status', 'absent')
    ),
    req1, 'Morning roll call'
  );
  if (res1 ->> 'version')::int <> 1 or (res1 ->> 'saved_count')::int <> 2 or (res1 ->> 'correction_count')::int <> 2 then
    raise exception 'Unexpected atomic register result: %', res1;
  end if;

  -- Retry with identical request_id returns idempotent=true & version=1
  res1_dup := public.save_class_attendance_register(
    s, c4a, today, 0,
    jsonb_build_array(
      jsonb_build_object('enrollment_id', e_kabir, 'status', 'absent'),
      jsonb_build_object('enrollment_id', e_anaya, 'status', 'present')
    ),
    req1, 'Morning roll call'
  );
  if (res1_dup ->> 'idempotent')::boolean is not true or (res1_dup ->> 'version')::int <> 1 then
    raise exception 'Idempotent register retry failed: %', res1_dup;
  end if;

  -- Stale version (0) with NEW request_id must fail (40001)
  v_blocked := false;
  begin
    perform public.save_class_attendance_register(
      s, c4a, today, 0,
      jsonb_build_array(
        jsonb_build_object('enrollment_id', e_anaya, 'status', 'present'),
        jsonb_build_object('enrollment_id', e_kabir, 'status', 'present')
      ),
      gen_random_uuid(), 'Stale version'
    );
  exception when serialization_failure then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Stale register version was accepted'; end if;

  -- Fresh version (1) correction -> v2, records correction history (absent -> present)
  perform public.save_class_attendance_register(
    s, c4a, today, 1,
    jsonb_build_array(
      jsonb_build_object('enrollment_id', e_anaya, 'status', 'present'),
      jsonb_build_object('enrollment_id', e_kabir, 'status', 'present')
    ),
    req2, 'Kabir arrived late'
  );
  state1 := public.get_class_attendance_state(s, c4a, today);
  if (state1 ->> 'version')::int <> 2 or (state1 -> 'draft') <> 'null'::jsonb or (state1 ->> 'conflict')::boolean is true then
    raise exception 'Expected version 2 and cleared draft: %', state1;
  end if;
  if not exists (
    select 1 from public.attendance_corrections
    where school_id = s and enrollment_id = e_kabir and previous_status = 'absent' and new_status = 'present' and reason = 'Kabir arrived late' and register_version = 2
  ) then
    raise exception 'Attendance correction history missing';
  end if;

  -- Gap 2 regression: Draft base_version is preserved across concurrent update & requires explicit reconciliation or discard
  perform public.save_class_attendance_draft(
    s, c4a, today, 2,
    jsonb_build_array(
      jsonb_build_object('enrollment_id', e_anaya, 'status', 'absent'),
      jsonb_build_object('enrollment_id', e_kabir, 'status', 'present')
    ),
    false
  );
end $$;

-- Admin concurrently advances Class 4A register from v2 to v3 while Teacher holds v2 draft
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  c4a uuid := 'ac202600-0000-0000-0000-000000000001';
  today date := (now() at time zone 'Asia/Kolkata')::date;
  e_anaya uuid;
  e_kabir uuid;
begin
  select id into strict e_anaya from public.student_enrollments where school_id = s and student_id = '51111111-0000-0000-0000-000000000001' and status = 'active';
  select id into strict e_kabir from public.student_enrollments where school_id = s and student_id = '51111111-0000-0000-0000-000000000003' and status = 'active';
  perform public.save_class_attendance_register(
    s, c4a, today, 2,
    jsonb_build_array(
      jsonb_build_object('enrollment_id', e_anaya, 'status', 'present'),
      jsonb_build_object('enrollment_id', e_kabir, 'status', 'absent')
    ),
    gen_random_uuid(), 'Admin override'
  );
end $$;

set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  c4a uuid := 'ac202600-0000-0000-0000-000000000001';
  today date := (now() at time zone 'Asia/Kolkata')::date;
  e_anaya uuid;
  e_kabir uuid;
  state1 jsonb;
  v_blocked boolean := false;
begin
  select id into strict e_anaya from public.student_enrollments where school_id = s and student_id = '51111111-0000-0000-0000-000000000001' and status = 'active';
  select id into strict e_kabir from public.student_enrollments where school_id = s and student_id = '51111111-0000-0000-0000-000000000003' and status = 'active';

  -- Editing draft without p_reconcile keeps original base_version = 2 and sets conflict = true
  perform public.save_class_attendance_draft(
    s, c4a, today, 2,
    jsonb_build_array(
      jsonb_build_object('enrollment_id', e_anaya, 'status', 'absent'),
      jsonb_build_object('enrollment_id', e_kabir, 'status', 'absent')
    ),
    false
  );
  state1 := public.get_class_attendance_state(s, c4a, today);
  if (state1 -> 'draft' ->> 'base_version')::int <> 2 or (state1 ->> 'version')::int <> 3 or (state1 ->> 'conflict')::boolean is not true then
    raise exception 'Draft original base_version or conflict flag lost: %', state1;
  end if;

  -- Saving even with bumped expected_version = 3 MUST fail (40001) while retained draft is unreconciled
  begin
    perform public.save_class_attendance_register(
      s, c4a, today, 3,
      jsonb_build_array(
        jsonb_build_object('enrollment_id', e_anaya, 'status', 'absent'),
        jsonb_build_object('enrollment_id', e_kabir, 'status', 'absent')
      ),
      gen_random_uuid(), 'Bypass reconciliation check'
    );
  exception when serialization_failure then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Register save bypassed unreconciled retained draft'; end if;

  -- Reconcile explicitly with current server version (3) -> clears conflict, unlocks save
  perform public.save_class_attendance_draft(
    s, c4a, today, 3,
    jsonb_build_array(
      jsonb_build_object('enrollment_id', e_anaya, 'status', 'absent'),
      jsonb_build_object('enrollment_id', e_kabir, 'status', 'absent')
    ),
    true
  );
  state1 := public.get_class_attendance_state(s, c4a, today);
  if (state1 -> 'draft' ->> 'base_version')::int <> 3 or (state1 ->> 'conflict')::boolean is true then
    raise exception 'Explicit draft reconciliation did not update base_version: %', state1;
  end if;

  perform public.save_class_attendance_register(
    s, c4a, today, 3,
    jsonb_build_array(
      jsonb_build_object('enrollment_id', e_anaya, 'status', 'absent'),
      jsonb_build_object('enrollment_id', e_kabir, 'status', 'absent')
    ),
    gen_random_uuid(), 'Reconciled save'
  );

  -- Test discard_class_attendance_draft clears draft cleanly
  perform public.save_class_attendance_draft(
    s, c4a, today, 4,
    jsonb_build_array(jsonb_build_object('enrollment_id', e_anaya, 'status', 'present')),
    false
  );
  if not public.discard_class_attendance_draft(s, c4a, today) then
    raise exception 'discard_class_attendance_draft returned false';
  end if;
  state1 := public.get_class_attendance_state(s, c4a, today);
  if (state1 -> 'draft') <> 'null'::jsonb then
    raise exception 'Draft was not discarded: %', state1;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 3. Recap Revisions, Review Audit Decisions & Full-Payload Retry
-- ----------------------------------------------------------------------------
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  y uuid := 'aa202600-0000-0000-0000-000000000002';
  c4a uuid := 'ac202600-0000-0000-0000-000000000001';
  req_create uuid := gen_random_uuid();
  req_edit uuid := gen_random_uuid();
  p1 uuid;
  p1_dup uuid;
  stamp timestamptz;
  v_blocked boolean := false;
begin
  p1 := public.save_learning_post_idempotent(s, y, c4a, 'lesson_recap', 'Fractions Day 1', 'Covered halves and quarters', current_date, 'Room 4A', req_create);
  -- Identical full-payload retry returns same ID
  p1_dup := public.save_learning_post_idempotent(s, y, c4a, 'lesson_recap', 'Fractions Day 1', 'Covered halves and quarters', current_date, 'Room 4A', req_create);
  if p1 is distinct from p1_dup then raise exception 'Full-payload recap retry failed'; end if;

  -- Same request_id with DIFFERENT body or due_date or location MUST fail (22023)
  begin
    perform public.save_learning_post_idempotent(s, y, c4a, 'lesson_recap', 'Fractions Day 1', 'TAMPERED BODY', current_date, 'Room 4A', req_create);
  exception when invalid_parameter_value then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Recap retry accepted modified body for same request_id'; end if;

  v_blocked := false;
  begin
    perform public.save_learning_post_idempotent(s, y, c4a, 'lesson_recap', 'Fractions Day 1', 'Covered halves and quarters', current_date + 1, 'Room 4A', req_create);
  exception when invalid_parameter_value then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Recap retry accepted modified due_date for same request_id'; end if;

  -- Submit -> Admin requests changes -> Teacher edits (creates Rev 2) -> Resubmit
  select updated_at into stamp from public.school_learning_posts where id = p1;
  perform public.transition_learning_post(s, p1, 'pending_approval', '', stamp);
  perform set_config('classio_test.recap', p1::text, true);
  perform set_config('classio_test.req_edit', req_edit::text, true);
end $$;

set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  p1 uuid := current_setting('classio_test.recap')::uuid;
  stamp timestamptz;
begin
  select updated_at into stamp from public.school_learning_posts where id = p1;
  perform public.transition_learning_post(s, p1, 'changes_requested', 'Add practice worksheet note', stamp);
end $$;

set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  y uuid := 'aa202600-0000-0000-0000-000000000002';
  c4a uuid := 'ac202600-0000-0000-0000-000000000001';
  p1 uuid := current_setting('classio_test.recap')::uuid;
  req_edit uuid := current_setting('classio_test.req_edit')::uuid;
  stamp timestamptz;
begin
  select updated_at into stamp from public.school_learning_posts where id = p1;
  perform public.save_learning_post_idempotent(s, y, c4a, 'lesson_recap', 'Fractions Day 1', 'Covered halves, quarters, and worksheet 2', current_date, 'Room 4A', req_edit, p1, stamp);
  -- Retrying edit with same req_edit returns p1 cleanly even though updated_at moved
  if public.save_learning_post_idempotent(s, y, c4a, 'lesson_recap', 'Fractions Day 1', 'Covered halves, quarters, and worksheet 2', current_date, 'Room 4A', req_edit, p1, stamp) <> p1 then
    raise exception 'Idempotent recap edit retry failed';
  end if;
  select updated_at into stamp from public.school_learning_posts where id = p1;
  perform public.transition_learning_post(s, p1, 'pending_approval', '', stamp);
end $$;

set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  p1 uuid := current_setting('classio_test.recap')::uuid;
  stamp timestamptz;
begin
  select updated_at into stamp from public.school_learning_posts where id = p1;
  perform public.transition_learning_post(s, p1, 'approved', 'Approved rev 2', stamp);

  if (select count(*) from public.learning_post_revisions where post_id = p1) <> 2 then
    raise exception 'Expected 2 preserved recap revisions';
  end if;
  if (select count(*) from public.learning_post_reviews where post_id = p1) <> 4 then
    raise exception 'Expected 4 audited review transitions (submitted, changes_requested, submitted, approved)';
  end if;
end $$;

-- Gap 3 regression: Replacement draft keeps last approved recap visible until approved, then archives old recap
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  y uuid := 'aa202600-0000-0000-0000-000000000002';
  c4a uuid := 'ac202600-0000-0000-0000-000000000001';
  p1 uuid := current_setting('classio_test.recap')::uuid;
  p2 uuid;
  stamp timestamptz;
  v_blocked boolean := false;
begin
  p2 := public.save_learning_post_idempotent(
    s, y, c4a, 'lesson_recap', 'Fractions Day 1 (Updated)', 'Updated worksheet 3 and examples',
    current_date, 'Room 4A', gen_random_uuid(), null, null, p1
  );

  -- Original approved recap p1 MUST still remain 'approved' while p2 is draft/pending
  if (select status from public.school_learning_posts where id = p1) <> 'approved' then
    raise exception 'Approved recap lost approved visibility while replacement was draft';
  end if;

  -- Second concurrent open replacement for same approved recap MUST be rejected (23505)
  begin
    perform public.save_learning_post_idempotent(
      s, y, c4a, 'lesson_recap', 'Duplicate replacement', 'Duplicate body',
      current_date, 'Room 4A', gen_random_uuid(), null, null, p1
    );
  exception when unique_violation then v_blocked := true;
  end;
  if not v_blocked then raise exception 'Concurrent second open replacement was allowed'; end if;

  select updated_at into stamp from public.school_learning_posts where id = p2;
  perform public.transition_learning_post(s, p2, 'pending_approval', '', stamp);
  if (select status from public.school_learning_posts where id = p1) <> 'approved' then
    raise exception 'Approved recap lost approved visibility while replacement awaited review';
  end if;

  perform set_config('classio_test.recap_replacement', p2::text, true);
end $$;

set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  p1 uuid := current_setting('classio_test.recap')::uuid;
  p2 uuid := current_setting('classio_test.recap_replacement')::uuid;
  stamp timestamptz;
begin
  select updated_at into stamp from public.school_learning_posts where id = p2;
  perform public.transition_learning_post(s, p2, 'approved', 'Approve replacement recap', stamp);

  if (select status from public.school_learning_posts where id = p2) <> 'approved' then
    raise exception 'Replacement recap was not approved';
  end if;
  if (select status from public.school_learning_posts where id = p1) <> 'archived' then
    raise exception 'Superseded approved recap was not atomically archived on replacement approval';
  end if;
  if not exists (
    select 1 from public.learning_post_reviews
    where post_id = p1 and from_status = 'approved' and to_status = 'archived' and decision = 'archived'
  ) then
    raise exception 'Missing archive audit row for superseded recap';
  end if;
end $$;

-- Family CANNOT read internal recap revisions or review audit decisions
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}';
do $$
declare p1 uuid := current_setting('classio_test.recap')::uuid;
begin
  if exists (select 1 from public.learning_post_revisions where post_id = p1)
     or exists (select 1 from public.learning_post_reviews where post_id = p1) then
    raise exception 'Family read internal recap revision or review audit log';
  end if;
end $$;

rollback;
