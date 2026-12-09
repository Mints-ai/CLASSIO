-- ============================================================================
-- CLASSIO DB Test 14: Forward Migration 202612090004 Pilot DB Hardening
-- ============================================================================
-- Runs in default pilot mode (staff_only_pilot = true) inside a rolled-back
-- transaction. Verifies:
--   1. Staff invitations are enforced at the database layer (direct table
--      writes revoked from authenticated, p_user_id rejected in provisioning,
--      and trigger blocks linking school_staff.user_id without an accepted
--      verified staff_invitations row).
--   2. Direct Supabase / PostgREST family, guardian, and family-messaging
--      queries and RPCs fail closed in pilot mode while two-role staff
--      workflows continue cleanly.
-- ============================================================================

begin;

set local search_path = public, auth, extensions, pg_temp;

do $$
begin
  if not public.is_staff_only_pilot_mode() then
    raise exception 'Expected default pilot mode to be true';
  end if;
end $$;

insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role)
values (
  '10000000-0000-0000-0000-000000000072',
  'db.lock.teacher@sunrise.example.edu',
  now(),
  '{"provider":"email"}',
  '{}',
  'authenticated',
  'authenticated'
);

-- ----------------------------------------------------------------------------
-- 1. deployment_settings is locked from authenticated/anon reads & writes
-- ----------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
declare v_blocked boolean := false;
begin
  begin
    perform * from public.deployment_settings;
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'authenticated user read deployment_settings'; end if;

  v_blocked := false;
  begin
    update public.deployment_settings set bool_value = false where key = 'staff_only_pilot';
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'authenticated user mutated deployment_settings'; end if;
end $$;

-- ----------------------------------------------------------------------------
-- 2. Direct school_staff table writes & uninvited user_id linking are blocked
-- ----------------------------------------------------------------------------
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  v_staff record;
  v_blocked boolean := false;
begin
  -- AAL2 admin direct INSERT/UPDATE on school_staff via PostgREST/RLS must fail (42501)
  begin
    insert into public.school_staff (school_id, user_id, staff_role, full_name, email, title, is_active)
    values (s, '10000000-0000-0000-0000-000000000072', 'teacher', 'Bypass Teacher', 'db.lock.teacher@sunrise.example.edu', '', true);
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'authenticated admin inserted school_staff directly'; end if;

  v_blocked := false;
  begin
    update public.school_staff
       set full_name = 'Tampered Name'
     where id = 'a1111111-0000-0000-0000-000000000002';
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'authenticated admin updated school_staff directly'; end if;

  -- Provision unlinked record cleanly
  select * into strict v_staff from public.admin_provision_staff(
    s, 'db.lock.teacher@sunrise.example.edu', 'DB Lock Teacher', 'teacher', 'Lab Teacher'
  );
  if v_staff.user_id is not null or v_staff.linked then
    raise exception 'admin_provision_staff linked user without invite';
  end if;
  perform set_config('classio_test.lock_staff', v_staff.staff_id::text, true);
end $$;

-- Even privileged table-owner / service_role update with JWT context linking user_id
-- WITHOUT an accepted verified staff_invitations row must be rejected by trigger (42501)
reset role;
do $$
declare
  v_staff_id uuid := current_setting('classio_test.lock_staff')::uuid;
  v_blocked boolean := false;
begin
  perform set_config('request.jwt.claims', '{"sub":"service","role":"service_role"}', true);
  begin
    insert into public.user_profiles (id, school_id, role, full_name, email, status)
    values ('10000000-0000-0000-0000-000000000072', 'aaaaaaaa-0000-0000-0000-000000000001', 'teacher', 'DB Lock Teacher', 'db.lock.teacher@sunrise.example.edu', 'active')
    on conflict (id) do nothing;

    update public.school_staff
       set user_id = '10000000-0000-0000-0000-000000000072'
     where id = v_staff_id;
  exception when insufficient_privilege then v_blocked := true;
  end;
  perform set_config('request.jwt.claims', '', true);
  if not v_blocked then raise exception 'Trigger allowed uninvited school_staff.user_id link under JWT/API context'; end if;
end $$;

-- With issued & redeemed verified staff invitation, linkage succeeds cleanly
set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
begin
  perform public.admin_issue_staff_invitation(
    'aaaaaaaa-0000-0000-0000-000000000001',
    current_setting('classio_test.lock_staff')::uuid,
    encode(digest(convert_to(repeat('c', 64), 'utf8'), 'sha256'), 'hex'),
    24
  );
end $$;

set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000072","role":"authenticated","aal":"aal1"}';
do $$
declare v_res jsonb;
begin
  v_res := public.redeem_staff_invitation(repeat('c', 64));
  if (v_res ->> 'status') <> 'active' then
    raise exception 'Verified staff invitation redemption failed: %', v_res;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 3. Direct Supabase / PostgREST family access is completely blocked in pilot mode
-- ----------------------------------------------------------------------------
set local role anon;
do $$
declare v_blocked boolean := false;
begin
  begin
    perform public.check_family_invitation('parent@sunrise.example.edu', repeat('a', 64));
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'anon check_family_invitation succeeded in pilot mode'; end if;
end $$;

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}';
do $$
declare
  v_e uuid := 'e1111111-0000-0000-0000-000000000001';
  v_blocked boolean;
begin
  if public.current_user_school_id() is not null
     or public.current_user_role() is not null
     or public.current_active_family_id() is not null then
    raise exception 'Family user retained active session helpers in pilot mode';
  end if;

  if exists (select 1 from public.schools)
     or exists (select 1 from public.academic_years)
     or exists (select 1 from public.students)
     or exists (select 1 from public.student_enrollments)
     or exists (select 1 from public.families)
     or exists (select 1 from public.family_student_links)
     or exists (select 1 from public.family_guardians)
     or exists (select 1 from public.student_guardian_links)
     or exists (select 1 from public.family_devices)
     or exists (select 1 from public.school_timetable_periods)
     or exists (select 1 from public.school_learning_posts)
     or exists (select 1 from public.family_teacher_threads)
     or exists (select 1 from public.family_teacher_messages)
     or exists (select 1 from public.family_learning_responses) then
    raise exception 'Family user read table rows directly in pilot mode';
  end if;

  v_blocked := false;
  begin
    perform * from public.get_my_family_children();
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'get_my_family_children allowed in pilot mode'; end if;

  v_blocked := false;
  begin
    perform * from public.get_my_family_enrollment_history();
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'get_my_family_enrollment_history allowed in pilot mode'; end if;

  v_blocked := false;
  begin
    perform * from public.get_my_child_attendance(v_e);
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'get_my_child_attendance allowed in pilot mode'; end if;

  v_blocked := false;
  begin
    perform * from public.get_my_child_fees(v_e);
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'get_my_child_fees allowed in pilot mode'; end if;

  v_blocked := false;
  begin
    perform * from public.get_my_child_transport(v_e);
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'get_my_child_transport allowed in pilot mode'; end if;

  v_blocked := false;
  begin
    perform * from public.get_my_child_progress(v_e);
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'get_my_child_progress allowed in pilot mode'; end if;

  v_blocked := false;
  begin
    perform * from public.get_my_child_learning_posts(v_e);
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'get_my_child_learning_posts allowed in pilot mode'; end if;

  v_blocked := false;
  begin
    perform public.set_family_learning_response(gen_random_uuid(), v_e, 'read');
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'set_family_learning_response allowed in pilot mode'; end if;

  v_blocked := false;
  begin
    perform public.redeem_family_invitation(repeat('a', 64));
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'redeem_family_invitation allowed in pilot mode'; end if;

  v_blocked := false;
  begin
    perform * from public.list_my_conversations();
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'list_my_conversations allowed in pilot mode'; end if;
end $$;

-- School admin & teacher direct family-management / messaging / guardian calls also blocked in pilot mode
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  v_e uuid := 'e1111111-0000-0000-0000-000000000001';
  v_blocked boolean := false;
begin
  if exists (select 1 from public.families)
     or exists (select 1 from public.family_guardians)
     or exists (select 1 from public.family_student_links)
     or exists (select 1 from public.student_guardian_links)
     or exists (select 1 from public.family_invitations) then
    raise exception 'Admin read family tables directly in pilot mode';
  end if;

  begin
    perform public.issue_family_invitation(s, v_e, 'Test Fam', 'fam@example.com', repeat('a', 64));
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'issue_family_invitation allowed in pilot mode'; end if;

  v_blocked := false;
  begin
    perform * from public.list_school_family_links(s);
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'list_school_family_links allowed in pilot mode'; end if;

  v_blocked := false;
  begin
    perform * from public.get_admin_student_guardian_links(s, null);
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'get_admin_student_guardian_links allowed in pilot mode'; end if;

  -- Confirm staff school/class access still works normally in pilot mode
  if (select count(*) from public.students where school_id = s) < 2 then
    raise exception 'Admin lost staff access to students in pilot mode';
  end if;
end $$;

set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
do $$
declare v_blocked boolean := false;
begin
  begin
    perform * from public.get_teacher_message_contacts();
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'get_teacher_message_contacts allowed in pilot mode'; end if;

  v_blocked := false;
  begin
    perform * from public.get_teacher_student_contacts('aaaaaaaa-0000-0000-0000-000000000001', '51111111-0000-0000-0000-000000000001');
  exception when insufficient_privilege then v_blocked := true;
  end;
  if not v_blocked then raise exception 'get_teacher_student_contacts allowed in pilot mode'; end if;

  if (select count(*) from public.students) <> 2 then
    raise exception 'Teacher lost assigned Class 4A roster access in pilot mode';
  end if;
end $$;

rollback;
