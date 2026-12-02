-- ============================================================================
-- CLASSIO DB Test 04: Invitation Redemption & Lifecycle Transitions (Executable SQL)
-- ============================================================================
-- Precondition: Migrations 0001..0003 and supabase/seed/dev_seed.sql applied.
-- Status in Phase 1.2: NOT EXECUTED (awaiting Supabase Cloud dev project in Phase 2).
-- ============================================================================

begin;

-- 1. Authorized redemption through redeem_family_invitation RPC (Sharma Family)
set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000005","role":"authenticated","aal":"aal1"}';

do $$
declare
  v_res jsonb;
  v_count integer;
begin
  v_res := public.redeem_family_invitation(encode(digest('dev-sharma-invite-token', 'sha256'), 'hex'));
  if (v_res ->> 'status') <> 'active' then
    raise exception 'ASSERTION FAILED: Expected active status from redeem_family_invitation, got %', v_res using errcode = 'P9999';
  end if;

  -- Verify post-operation state across families, family_student_links, family_invitations, and students
  if not exists (
    select 1 from public.families
    where id = 'f1111111-0000-0000-0000-000000000002'
      and status = 'active'
      and auth_user_id = '10000000-0000-0000-0000-000000000005'
      and activated_at is not null
  ) then
    raise exception 'ASSERTION FAILED: Sharma Family not properly activated' using errcode = 'P9999';
  end if;

  if not exists (
    select 1 from public.family_student_links
    where id = 'c1111111-0000-0000-0000-000000000004'
      and status = 'verified'
      and verified_at is not null
  ) then
    raise exception 'ASSERTION FAILED: Sharma-Kabir link not verified' using errcode = 'P9999';
  end if;

  if not exists (
    select 1 from public.family_invitations
    where id = 'e1111111-0000-0000-0000-000000000001'
      and status = 'accepted'
      and accepted_by_user_id = '10000000-0000-0000-0000-000000000005'
  ) then
    raise exception 'ASSERTION FAILED: Invitation not marked accepted' using errcode = 'P9999';
  end if;

  select count(*) into v_count from public.students;
  if v_count <> 1 then
    raise exception 'ASSERTION FAILED: Newly activated Sharma Family should see 1 student (Kabir), got %', v_count using errcode = 'P9999';
  end if;

  raise notice 'PASS: Authorized invitation redemption atomically activated family and student access';
end $$;

-- 2. Invalid lifecycle transitions as aal2 School Admin
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

do $$
declare
  v_blocked boolean;
begin
  -- Negative: Cannot restore a revoked family_student_links row
  v_blocked := false;
  begin
    perform public.admin_verify_family_student_link('c1111111-0000-0000-0000-000000000003');
  exception
    when sqlstate 'P0006' then
      v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'ASSERTION FAILED: Revoked family-student link was restored' using errcode = 'P9999';
  end if;

  -- Archive Sharma Family, then verify it CANNOT be reactivated
  perform public.admin_set_family_status('f1111111-0000-0000-0000-000000000002', 'archived');

  v_blocked := false;
  begin
    perform public.admin_set_family_status('f1111111-0000-0000-0000-000000000002', 'active');
  exception
    when sqlstate 'P0005' then
      v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'ASSERTION FAILED: Archived family was reactivated' using errcode = 'P9999';
  end if;

  raise notice 'PASS: Invalid family and relationship lifecycle transitions blocked';
end $$;

rollback;
