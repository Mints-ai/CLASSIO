-- ============================================================================
-- CLASSIO Test 10: Guardian Privacy & Authorization Hardening
-- ============================================================================
-- Verifies:
--   1. Families cannot SELECT safeguarding `notes` from student_guardian_links.
--   2. Families can still SELECT non-note columns from student_guardian_links.
--   3. Teachers and AAL1 admins are denied get_admin_student_guardian_links.
--   4. AAL2 school_admin can read safeguarding `notes` via RPC.
--   5. Suspending a family blocks teacher access to family_guardians.
-- ============================================================================

begin;

do $$ begin if to_regclass('public.deployment_settings') is not null then update public.deployment_settings set bool_value = false where key = 'staff_only_pilot'; end if; end $$;

-- 1. Active family can read non-note columns, but SELECT notes fails (42501)
set local role authenticated;
set local request.jwt.claims to '{"sub": "10000000-0000-0000-0000-000000000004", "role": "authenticated", "aal": "aal1"}';

do $$
declare
  v_count integer;
  v_blocked boolean := false;
begin
  select count(id) into v_count from public.student_guardian_links;
  if v_count < 1 then
    raise exception 'ASSERTION FAILED: Expected family to read non-note student_guardian_links columns' using errcode = 'P9999';
  end if;

  begin
    execute 'select notes from public.student_guardian_links limit 1';
  exception
    when insufficient_privilege then
      v_blocked := true;
  end;

  if not v_blocked then
    raise exception 'ASSERTION FAILED: Family could SELECT student_guardian_links.notes' using errcode = 'P9999';
  end if;
end $$;

-- 2. Teacher cannot call get_admin_student_guardian_links
set local request.jwt.claims to '{"sub": "10000000-0000-0000-0000-000000000002", "role": "authenticated", "aal": "aal1"}';

do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform * from public.get_admin_student_guardian_links('aaaaaaaa-0000-0000-0000-000000000001', null);
  exception
    when insufficient_privilege then
      v_blocked := true;
  end;

  if not v_blocked then
    raise exception 'ASSERTION FAILED: Teacher called get_admin_student_guardian_links' using errcode = 'P9999';
  end if;
end $$;

-- 3. AAL1 admin is denied get_admin_student_guardian_links; AAL2 admin succeeds
set local request.jwt.claims to '{"sub": "10000000-0000-0000-0000-000000000001", "role": "authenticated", "aal": "aal1"}';

do $$
declare
  v_blocked boolean := false;
begin
  begin
    perform * from public.get_admin_student_guardian_links('aaaaaaaa-0000-0000-0000-000000000001', null);
  exception
    when insufficient_privilege then
      v_blocked := true;
  end;

  if not v_blocked then
    raise exception 'ASSERTION FAILED: AAL1 admin called get_admin_student_guardian_links' using errcode = 'P9999';
  end if;
end $$;

set local request.jwt.claims to '{"sub": "10000000-0000-0000-0000-000000000001", "role": "authenticated", "aal": "aal2"}';

do $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.get_admin_student_guardian_links('aaaaaaaa-0000-0000-0000-000000000001', null);
  if v_count < 1 then
    raise exception 'ASSERTION FAILED: AAL2 admin could not read student_guardian_links via RPC' using errcode = 'P9999';
  end if;

  -- Suspend Nair Family and verify teacher loses direct family_guardians visibility
  perform public.admin_set_family_status('f1111111-0000-0000-0000-000000000001'::uuid, 'suspended'::text);
end $$;

set local request.jwt.claims to '{"sub": "10000000-0000-0000-0000-000000000002", "role": "authenticated", "aal": "aal1"}';

do $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.family_guardians
  where family_id = 'f1111111-0000-0000-0000-000000000001';

  if v_count <> 0 then
    raise exception 'ASSERTION FAILED: Teacher read family_guardians for suspended family (% rows)', v_count using errcode = 'P9999';
  end if;
end $$;

rollback;
