-- ============================================================================
-- CLASSIO DB Test 02: RLS Isolation, MFA, Guardian Privacy & Immutability
-- ============================================================================
-- Precondition: Migrations 0001..0003 and supabase/seed/dev_seed.sql applied.
-- Status in Phase 1.2: NOT EXECUTED (awaiting Supabase Cloud dev project in Phase 2).
-- ============================================================================

begin;

do $$ begin if to_regclass('public.deployment_settings') is not null then update public.deployment_settings set bool_value = false where key = 'staff_only_pilot'; end if; end $$;

-- 1. Authorized Nair Family: student scope, shared-student privacy, device & immutability
set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}';

do $$
declare
  v_count integer;
  v_rows integer;
  v_blocked boolean;
  v_status text;
  v_dev_id uuid := '91111111-0000-0000-0000-000000000001';
  v_dev_name text;
begin
  -- Verify Nair Family sees ONLY 2 verified children (Anaya & Rohan)
  select count(*) into v_count from public.students;
  if v_count <> 2 then
    raise exception 'ASSERTION FAILED: Expected 2 verified students for Nair Family, got %', v_count using errcode = 'P9999';
  end if;

  -- Shared-student privacy: Rohan is also linked to Co-Parent Household (f1111111-...-0003),
  -- but Nair Family must see ONLY its own student_guardian_links (2 rows: pickup + custody_restricted)
  -- and ZERO rows belonging to Co-Parent Household.
  select count(*) into v_count
  from public.student_guardian_links
  where family_id <> 'f1111111-0000-0000-0000-000000000001';
  if v_count <> 0 then
    raise exception 'ASSERTION FAILED: Cross-family student_guardian_links exposed (% rows)', v_count using errcode = 'P9999';
  end if;

  select count(*) into v_count from public.family_guardians where family_id <> 'f1111111-0000-0000-0000-000000000001';
  if v_count <> 0 then
    raise exception 'ASSERTION FAILED: Cross-family family_guardians exposed (% rows)', v_count using errcode = 'P9999';
  end if;

  -- Negative: Family cannot escalate user_profiles.role (SECURITY INVOKER trigger raises 42501)
  v_blocked := false;
  begin
    update public.user_profiles
       set role = 'school_admin'
     where id = '10000000-0000-0000-0000-000000000004';
  exception
    when insufficient_privilege or sqlstate '42501' then
      v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'ASSERTION FAILED: Family role escalation was not blocked' using errcode = 'P9999';
  end if;

  -- Legitimate device registration & metadata update
  insert into public.family_devices (id, school_id, family_id, auth_user_id, device_identifier, device_name, platform, push_token)
  values (
    v_dev_id,
    'aaaaaaaa-0000-0000-0000-000000000001',
    'f1111111-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000004',
    'nair-ios-01',
    'Priya iPhone',
    'ios',
    'push-token-1'
  );

  update public.family_devices
     set device_name = 'Priya iPhone 16',
         push_token = 'push-token-2'
   where id = v_dev_id;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'ASSERTION FAILED: Expected legitimate device metadata update to affect 1 row, got %', v_rows using errcode = 'P9999';
  end if;

  select device_name into v_dev_name from public.family_devices where id = v_dev_id;
  if v_dev_name <> 'Priya iPhone 16' then
    raise exception 'ASSERTION FAILED: Device name not updated' using errcode = 'P9999';
  end if;

  -- Negative: Family device owner cannot directly modify session_id, revoked_at, or revoked_by
  v_blocked := false;
  begin
    update public.family_devices
       set session_id = '99999999-0000-0000-0000-000000000001'
     where id = v_dev_id;
  exception
    when insufficient_privilege or sqlstate '42501' then
      v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'ASSERTION FAILED: Device owner was able to set session_id directly' using errcode = 'P9999';
  end if;

  -- Authorized device revocation via RPC clears push_token and blocks subsequent direct reactivation
  perform public.revoke_family_device(v_dev_id, 'Lost device');

  select status into v_status from public.families where id = 'f1111111-0000-0000-0000-000000000001';
  if v_status <> 'active' then
    raise exception 'ASSERTION FAILED: Device revocation unexpectedly altered family status' using errcode = 'P9999';
  end if;

  if not exists (
    select 1 from public.family_devices
    where id = v_dev_id and revoked_at is not null and push_token is null
  ) then
    raise exception 'ASSERTION FAILED: Device revocation did not set revoked_at and clear push_token' using errcode = 'P9999';
  end if;

  -- Negative: Device owner cannot clear revoked_at or update metadata on a revoked device
  v_blocked := false;
  begin
    update public.family_devices set revoked_at = null where id = v_dev_id;
  exception
    when insufficient_privilege or sqlstate '42501' then
      v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'ASSERTION FAILED: Device owner was able to clear revoked_at' using errcode = 'P9999';
  end if;

  update public.family_devices set device_name = 'Reactivated?' where id = v_dev_id;
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then
    raise exception 'ASSERTION FAILED: Revoked device accepted metadata update' using errcode = 'P9999';
  end if;

  raise notice 'PASS: Family scope, shared-student privacy, device lifecycle & immutability verified';
end $$;

-- 2. Teacher class & guardian privacy isolation (Ms. Meera Joseph assigned ONLY to Class 4A)
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';

do $$
declare
  v_count integer;
begin
  -- Sees ONLY Class 4A students (Anaya & Kabir = 2)
  select count(*) into v_count from public.students;
  if v_count <> 2 then
    raise exception 'ASSERTION FAILED: Expected 2 Class 4A students for Teacher 1, got %', v_count using errcode = 'P9999';
  end if;

  -- Sees ONLY permitted primary contact Priya Nair (d1111111-...-0001),
  -- NOT custody_restricted (d1111111-...-0004), NOT pending Sharma (d1111111-...-0003), NOT Oakridge (d2222222-...-0001)
  select count(*) into v_count from public.family_guardians;
  if v_count <> 1 then
    raise exception 'ASSERTION FAILED: Expected 1 permitted guardian for Teacher 1, got %', v_count using errcode = 'P9999';
  end if;

  if not exists (select 1 from public.family_guardians where id = 'd1111111-0000-0000-0000-000000000001') then
    raise exception 'ASSERTION FAILED: Teacher 1 could not read permitted primary guardian Priya Nair' using errcode = 'P9999';
  end if;

  -- Teacher must NOT be able to SELECT student_guardian_links directly (prevents safeguarding notes exposure)
  select count(*) into v_count from public.student_guardian_links;
  if v_count <> 0 then
    raise exception 'ASSERTION FAILED: Teacher 1 had direct SELECT access to student_guardian_links (% rows)', v_count using errcode = 'P9999';
  end if;

  -- Teacher uses restricted contact projection RPC: sees Priya Nair for Anaya, excludes custody_restricted
  select count(*) into v_count
  from public.get_teacher_student_contacts('aaaaaaaa-0000-0000-0000-000000000001', '51111111-0000-0000-0000-000000000001');
  if v_count <> 1 then
    raise exception 'ASSERTION FAILED: Expected 1 permitted contact via get_teacher_student_contacts for Anaya, got %', v_count using errcode = 'P9999';
  end if;

  if not exists (
    select 1
    from public.get_teacher_student_contacts('aaaaaaaa-0000-0000-0000-000000000001', '51111111-0000-0000-0000-000000000001') c
    where c.guardian_id = 'd1111111-0000-0000-0000-000000000001'
  ) then
    raise exception 'ASSERTION FAILED: get_teacher_student_contacts did not return Priya Nair' using errcode = 'P9999';
  end if;

  -- Teacher gets 0 contacts for unassigned student (Rohan in Class 2A)
  select count(*) into v_count
  from public.get_teacher_student_contacts('aaaaaaaa-0000-0000-0000-000000000001', '51111111-0000-0000-0000-000000000002');
  if v_count <> 0 then
    raise exception 'ASSERTION FAILED: Teacher 1 saw contacts for unassigned student Rohan (% rows)', v_count using errcode = 'P9999';
  end if;

  raise notice 'PASS: Teacher class & guardian privacy isolation verified';
end $$;

-- 3. Admin MFA enforcement + blocked direct sensitive mutations
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

do $$
declare
  v_is_admin boolean;
begin
  select public.is_school_admin('aaaaaaaa-0000-0000-0000-000000000001') into v_is_admin;
  if v_is_admin then
    raise exception 'ASSERTION FAILED: Admin with aal1 claim was authorized' using errcode = 'P9999';
  end if;
  raise notice 'PASS: Admin with aal1 claim denied';
end $$;

set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

do $$
declare
  v_blocked boolean;
  v_count integer;
begin
  if not public.is_school_admin('aaaaaaaa-0000-0000-0000-000000000001') then
    raise exception 'ASSERTION FAILED: Admin with aal2 claim was denied' using errcode = 'P9999';
  end if;

  -- Admin sees only Sunrise students (3), NOT Oakridge (1)
  select count(*) into v_count from public.students;
  if v_count <> 3 then
    raise exception 'ASSERTION FAILED: Expected 3 Sunrise students, got %', v_count using errcode = 'P9999';
  end if;

  -- Negative: Even aal2 admin CANNOT directly mutate families.auth_user_id
  v_blocked := false;
  begin
    update public.families
       set auth_user_id = '10000000-0000-0000-0000-000000000005'
     where id = 'f1111111-0000-0000-0000-000000000001';
  exception
    when insufficient_privilege or sqlstate '42501' then
      v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'ASSERTION FAILED: aal2 admin was able to directly mutate families.auth_user_id' using errcode = 'P9999';
  end if;

  -- Negative: Even aal2 admin CANNOT directly insert an already-active family
  v_blocked := false;
  begin
    insert into public.families (school_id, family_code, family_name, status, auth_user_id, activated_at)
    values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      'FAM-BYPASS',
      'Bypass Family',
      'active',
      '10000000-0000-0000-0000-000000000005',
      now()
    );
  exception
    when insufficient_privilege or sqlstate '42501' then
      v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'ASSERTION FAILED: Direct insertion of pre-activated family was allowed' using errcode = 'P9999';
  end if;

  -- Negative: Admin cannot forge verified_by on family_student_links
  v_blocked := false;
  begin
    insert into public.family_student_links (school_id, family_id, student_id, status, verified_by, verified_at)
    values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      'f1111111-0000-0000-0000-000000000003',
      '51111111-0000-0000-0000-000000000001',
      'verified',
      '10000000-0000-0000-0000-000000000002',
      now()
    );
  exception
    when insufficient_privilege or sqlstate '42501' then
      v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'ASSERTION FAILED: Forged verification on family_student_links was allowed' using errcode = 'P9999';
  end if;

  -- Negative: Admin cannot forge invited_by on family_invitations
  -- (Column grant omits invited_by, or trigger overrides invited_by := auth.uid())
  v_blocked := false;
  begin
    insert into public.family_invitations (
      school_id, family_id, family_student_link_id,
      recipient_channel, recipient_email, token_hash,
      invited_by, expires_at
    ) values (
      'aaaaaaaa-0000-0000-0000-000000000001',
      'f1111111-0000-0000-0000-000000000002',
      'c1111111-0000-0000-0000-000000000004',
      'email',
      'forged@example.com',
      encode(digest('forged-token', 'sha256'), 'hex'),
      '10000000-0000-0000-0000-000000000002',
      now() + interval '1 day'
    );
  exception
    when insufficient_privilege or sqlstate '42501' or unique_violation then
      v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'ASSERTION FAILED: Forged invited_by on family_invitations was allowed' using errcode = 'P9999';
  end if;

  raise notice 'PASS: Admin MFA and sensitive column/audit protections verified';
end $$;

-- 4. Anon role has zero access
reset role;
set local role anon;

do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform 1 from public.students limit 1;
  exception
    when insufficient_privilege then
      v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'ASSERTION FAILED: anon role was able to query public.students' using errcode = 'P9999';
  end if;
  raise notice 'PASS: anon role denied access (42501)';
end $$;

rollback;
