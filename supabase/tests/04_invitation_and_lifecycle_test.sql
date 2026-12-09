-- ============================================================================
-- CLASSIO DB Test 04: Invitation Redemption & Lifecycle Transitions (Executable SQL)
-- ============================================================================
-- Precondition: Migrations 0001..0003 and supabase/seed/dev_seed.sql applied.
-- Status in Phase 1.2 (Pre-Migration Patch): NOT EXECUTED (awaiting Supabase Cloud).
-- ============================================================================

begin;

do $$ begin if to_regclass('public.deployment_settings') is not null then update public.deployment_settings set bool_value = false where key = 'staff_only_pilot'; end if; end $$;

set local search_path = public, extensions, pg_temp;

-- 1. Negative: Passing stored token_hash instead of raw token MUST be rejected
set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000005","role":"authenticated","aal":"aal1"}';

do $$
declare
  v_blocked boolean := false;
  v_stored_hash text := encode(digest(convert_to('dev-sharma-invite-token', 'utf8'), 'sha256'), 'hex');
begin
  begin
    perform public.redeem_family_invitation(v_stored_hash);
  exception
    when sqlstate 'P0002' then
      v_blocked := true;
  end;

  if not v_blocked then
    raise exception 'ASSERTION FAILED: Stored token_hash was accepted as redemption token' using errcode = 'P9999';
  end if;
  raise notice 'PASS: Stored token_hash cannot be replayed as raw redemption token (P0002)';
end $$;

-- 2. Authorized redemption with original raw token (Sharma Family)
do $$
declare
  v_res jsonb;
  v_count integer;
  v_blocked boolean;
begin
  v_res := public.redeem_family_invitation('dev-sharma-invite-token');
  if (v_res ->> 'status') <> 'active' then
    raise exception 'ASSERTION FAILED: Expected active status from redeem_family_invitation, got %', v_res using errcode = 'P9999';
  end if;

  -- Family actor sees newly verified student (Kabir = 1 row)
  select count(*) into v_count from public.students;
  if v_count <> 1 then
    raise exception 'ASSERTION FAILED: Newly activated Sharma Family should see 1 student (Kabir), got %', v_count using errcode = 'P9999';
  end if;

  -- Regression: Family actor CANNOT read family_invitations directly due to RLS (0 rows)
  select count(*) into v_count from public.family_invitations;
  if v_count <> 0 then
    raise exception 'ASSERTION FAILED: Family actor should not see family_invitations (% rows)', v_count using errcode = 'P9999';
  end if;

  -- Regression: Family actor CANNOT call internal trigger functions directly
  v_blocked := false;
  begin
    perform public.prevent_sensitive_family_mutation();
  exception
    when insufficient_privilege or sqlstate '0A000' then
      v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'ASSERTION FAILED: Authenticated role could execute internal trigger function' using errcode = 'P9999';
  end if;

  raise notice 'PASS: Family invitation redemption, student access, and RLS/function boundaries verified';
end $$;

-- 3. Switch to aal2 School Admin to verify accepted invitation & family/link records
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

do $$
declare
  v_blocked boolean;
begin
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

  raise notice 'PASS: Admin verification of accepted invitation and invalid lifecycle transitions verified';
end $$;

rollback;
