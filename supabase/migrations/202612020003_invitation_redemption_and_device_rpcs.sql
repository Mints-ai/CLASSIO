-- ============================================================================
-- CLASSIO Migration 0003: Hardened Invitation Redemption & Lifecycle/Device RPCs
-- ============================================================================
-- Hardened in Phase 1.2:
--   - Consistent lock ordering (families -> family_student_links -> family_invitations)
--     across redemption, verification, and revocation RPCs to prevent deadlocks
--   - Explicit family status transitions (archived families cannot be reactivated)
--   - Trusted admin RPCs for verifying/revoking family_student_links and
--     revoking invitations (deriving audit identities from auth.uid())
--   - Strict SHA-256 token_hash format check
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Atomic, Concurrency-Safe Family Invitation Redemption
-- ----------------------------------------------------------------------------
create or replace function public.redeem_family_invitation(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_user_email text;
  v_user_phone text;
  v_email_confirmed timestamptz;
  v_phone_confirmed timestamptz;
  v_token_hash text;
  v_inv_lookup record;
  v_inv public.family_invitations%rowtype;
  v_fam public.families%rowtype;
  v_link public.family_student_links%rowtype;
  v_school_status text;
  v_rows integer;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_token is null or length(trim(p_token)) < 16 then
    raise exception 'Invalid invitation token format' using errcode = '22023';
  end if;

  -- Hash the original invitation token inside the trusted function so the
  -- stored token_hash can never itself be replayed as a redemption token.
  v_token_hash := encode(digest(convert_to(p_token, 'utf8'), 'sha256'), 'hex');

  select u.email, u.phone, u.email_confirmed_at, u.phone_confirmed_at
    into v_user_email, v_user_phone, v_email_confirmed, v_phone_confirmed
  from auth.users u
  where u.id = v_uid;

  if not found then
    raise exception 'Authenticated user record not found' using errcode = '42501';
  end if;

  -- Resolve target IDs without lock first to enforce global lock order:
  -- families -> family_student_links -> family_invitations
  select fi.id, fi.school_id, fi.family_id, fi.family_student_link_id
    into v_inv_lookup
  from public.family_invitations fi
  where fi.token_hash = v_token_hash;

  if not found then
    raise exception 'Invalid invitation token' using errcode = 'P0002';
  end if;

  -- Prevent duplicate family account binding
  if exists (select 1 from public.families f where f.auth_user_id = v_uid) then
    raise exception 'User is already linked to an existing family account' using errcode = '23505';
  end if;

  -- Lock 1: families
  select *
    into v_fam
  from public.families f
  where f.id = v_inv_lookup.family_id
    and f.school_id = v_inv_lookup.school_id
  for update;

  if not found or v_fam.auth_user_id is not null or v_fam.status <> 'pending' then
    raise exception 'Family account is already bound or not eligible for activation' using errcode = 'P0005';
  end if;

  -- Lock 2: family_student_links
  select *
    into v_link
  from public.family_student_links fsl
  where fsl.id = v_inv_lookup.family_student_link_id
    and fsl.school_id = v_inv_lookup.school_id
    and fsl.family_id = v_inv_lookup.family_id
  for update;

  if not found or v_link.status <> 'pending' then
    raise exception 'Intended family-student relationship is not pending' using errcode = 'P0006';
  end if;

  -- Lock 3: family_invitations
  select *
    into v_inv
  from public.family_invitations fi
  where fi.id = v_inv_lookup.id
  for update;

  if not found or v_inv.status <> 'pending' or v_inv.revoked_at is not null or v_inv.accepted_at is not null then
    raise exception 'Invitation is no longer active' using errcode = 'P0003';
  end if;

  if v_inv.expires_at <= now() then
    raise exception 'Invitation has expired' using errcode = 'P0004';
  end if;

  -- Verify school is active
  select s.status into v_school_status
  from public.schools s
  where s.id = v_inv.school_id;

  if v_school_status is distinct from 'active' then
    raise exception 'School is not active' using errcode = '42501';
  end if;

  -- Verify invitation issuer remains an active school_admin
  if not exists (
    select 1
    from public.user_profiles up
    join public.school_staff ss
      on ss.school_id = up.school_id
     and ss.user_id = up.id
     and ss.staff_role = up.role
    where up.id = v_inv.invited_by
      and up.school_id = v_inv.school_id
      and up.role = 'school_admin'
      and up.status = 'active'
      and ss.staff_role = 'school_admin'
      and ss.is_active = true
  ) then
    raise exception 'Invitation issuer is no longer an active school administrator' using errcode = '42501';
  end if;

  -- Verify authenticated recipient against confirmed auth.users email/phone
  if v_inv.recipient_channel = 'email' then
    if v_email_confirmed is null or lower(coalesce(v_user_email, '')) <> lower(v_inv.recipient_email) then
      raise exception 'Authenticated email does not match confirmed invitation recipient' using errcode = '42501';
    end if;
  elsif v_inv.recipient_channel = 'phone' then
    if v_phone_confirmed is null or coalesce(v_user_phone, '') <> v_inv.recipient_phone then
      raise exception 'Authenticated phone does not match confirmed invitation recipient' using errcode = '42501';
    end if;
  end if;

  -- Ensure user_profile exists for this school as active 'family'
  insert into public.user_profiles (id, school_id, role, full_name, email, phone, status)
  values (v_uid, v_inv.school_id, 'family', v_fam.family_name, v_user_email, v_user_phone, 'active')
  on conflict (id) do nothing;

  if not exists (
    select 1 from public.user_profiles up
    where up.id = v_uid
      and up.school_id = v_inv.school_id
      and up.role = 'family'
      and up.status = 'active'
  ) then
    raise exception 'Conflicting user profile for this account' using errcode = '23505';
  end if;

  -- Atomically activate family, verify student link, and accept invitation
  update public.families
     set auth_user_id = v_uid,
         status = 'active',
         activated_at = now(),
         updated_at = now()
   where id = v_fam.id
     and status = 'pending'
     and auth_user_id is null;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Failed to activate family account' using errcode = 'P0005';
  end if;

  update public.family_student_links
     set status = 'verified',
         verified_by = v_inv.invited_by,
         verified_at = now(),
         updated_at = now()
   where id = v_link.id
     and status = 'pending';
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Failed to verify family-student relationship' using errcode = 'P0006';
  end if;

  update public.family_invitations
     set status = 'accepted',
         accepted_at = now(),
         accepted_by_user_id = v_uid
   where id = v_inv.id
     and status = 'pending';
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Failed to mark invitation accepted' using errcode = 'P0003';
  end if;

  return jsonb_build_object(
    'school_id', v_inv.school_id,
    'family_id', v_inv.family_id,
    'family_student_link_id', v_link.id,
    'status', 'active'
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. Trusted Admin Family & Relationship Lifecycle RPCs (MFA aal2 Enforced)
-- ----------------------------------------------------------------------------
create or replace function public.admin_set_family_status(p_family_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_fam public.families%rowtype;
  v_rows integer;
begin
  if p_status not in ('active', 'suspended', 'archived') then
    raise exception 'Invalid target family status' using errcode = '22023';
  end if;

  select * into v_fam from public.families where id = p_family_id for update;
  if not found then
    raise exception 'Family not found' using errcode = 'P0002';
  end if;

  if not public.is_school_admin(v_fam.school_id) then
    raise exception 'MFA-verified school administrator required' using errcode = '42501';
  end if;

  if v_fam.status = 'archived' then
    raise exception 'Archived families cannot be reactivated or modified' using errcode = 'P0005';
  end if;

  if v_fam.status = 'pending' and p_status = 'active' then
    raise exception 'Pending families must be activated through invitation redemption' using errcode = 'P0005';
  end if;

  if v_fam.status = 'pending' and p_status = 'suspended' then
    raise exception 'Pending families cannot be suspended; archive instead' using errcode = 'P0005';
  end if;

  if v_fam.auth_user_id is null and p_status = 'active' then
    raise exception 'Cannot activate a family without a bound auth_user_id' using errcode = 'P0005';
  end if;

  update public.families
     set status = p_status,
         updated_at = now()
   where id = p_family_id;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Failed to update family status' using errcode = 'P0005';
  end if;
end;
$$;

create or replace function public.admin_verify_family_student_link(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_link public.family_student_links%rowtype;
  v_fam public.families%rowtype;
  v_rows integer;
begin
  select * into v_link from public.family_student_links where id = p_link_id;
  if not found then
    raise exception 'Family-student link not found' using errcode = 'P0002';
  end if;

  if not public.is_school_admin(v_link.school_id) then
    raise exception 'MFA-verified school administrator required' using errcode = '42501';
  end if;

  -- Lock 1: families -> Lock 2: family_student_links
  select * into v_fam from public.families where id = v_link.family_id for update;
  select * into v_link from public.family_student_links where id = p_link_id for update;

  if v_fam.status <> 'active' then
    raise exception 'Family must be active before directly verifying additional student links' using errcode = 'P0005';
  end if;

  if v_link.status <> 'pending' then
    raise exception 'Only pending family-student links can be verified' using errcode = 'P0006';
  end if;

  update public.family_student_links
     set status = 'verified',
         verified_by = v_uid,
         verified_at = now(),
         updated_at = now()
   where id = p_link_id
     and status = 'pending';
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Failed to verify family-student link' using errcode = 'P0006';
  end if;
end;
$$;

create or replace function public.admin_revoke_family_student_link(p_link_id uuid, p_reason text default 'Admin revoked')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_link public.family_student_links%rowtype;
  v_rows integer;
begin
  select * into v_link from public.family_student_links where id = p_link_id;
  if not found then
    raise exception 'Family-student link not found' using errcode = 'P0002';
  end if;

  if not public.is_school_admin(v_link.school_id) then
    raise exception 'MFA-verified school administrator required' using errcode = '42501';
  end if;

  -- Lock 1: families -> Lock 2: family_student_links (matches redeem_family_invitation order)
  perform 1 from public.families where id = v_link.family_id for update;
  select * into v_link from public.family_student_links where id = p_link_id for update;

  if v_link.status = 'revoked' then
    raise exception 'Family-student link is already revoked' using errcode = 'P0006';
  end if;

  update public.family_student_links
     set status = 'revoked',
         revoked_by = v_uid,
         revoked_at = now(),
         revocation_reason = coalesce(nullif(trim(p_reason), ''), 'Admin revoked'),
         updated_at = now()
   where id = p_link_id
     and status in ('pending', 'verified');
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Failed to revoke family-student link' using errcode = 'P0006';
  end if;
end;
$$;

create or replace function public.admin_revoke_family_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_inv public.family_invitations%rowtype;
  v_rows integer;
begin
  select * into v_inv from public.family_invitations where id = p_invitation_id;
  if not found then
    raise exception 'Invitation not found' using errcode = 'P0002';
  end if;

  if not public.is_school_admin(v_inv.school_id) then
    raise exception 'MFA-verified school administrator required' using errcode = '42501';
  end if;

  perform 1 from public.families where id = v_inv.family_id for update;
  select * into v_inv from public.family_invitations where id = p_invitation_id for update;

  if v_inv.status <> 'pending' then
    raise exception 'Only pending invitations can be revoked' using errcode = 'P0003';
  end if;

  update public.family_invitations
     set status = 'revoked',
         revoked_by = v_uid,
         revoked_at = now()
   where id = p_invitation_id
     and status = 'pending';
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Failed to revoke invitation' using errcode = 'P0003';
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. Device Revocation & Push Token Removal (Separated from Auth Session Termination)
-- ----------------------------------------------------------------------------
create or replace function public.clear_family_device_push_token(p_device_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_rows integer;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  update public.family_devices
     set push_token = null
   where id = p_device_id
     and auth_user_id = v_uid
     and revoked_at is null;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Active device not found for user' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.revoke_family_device(p_device_id uuid, p_reason text default 'User revoked')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_device public.family_devices%rowtype;
  v_rows integer;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into v_device from public.family_devices where id = p_device_id for update;
  if not found then
    raise exception 'Device not found' using errcode = 'P0002';
  end if;

  if not (public.is_school_admin(v_device.school_id) or v_device.auth_user_id = v_uid) then
    raise exception 'Not authorized to revoke this device' using errcode = '42501';
  end if;

  update public.family_devices
     set revoked_at = now(),
         revoked_by = v_uid,
         revoked_reason = coalesce(nullif(trim(p_reason), ''), 'Revoked'),
         push_token = null
   where id = p_device_id
     and revoked_at is null;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Device was already revoked' using errcode = 'P0003';
  end if;
end;
$$;

revoke all on function public.redeem_family_invitation(text) from public, anon;
revoke all on function public.admin_set_family_status(uuid, text) from public, anon;
revoke all on function public.admin_verify_family_student_link(uuid) from public, anon;
revoke all on function public.admin_revoke_family_student_link(uuid, text) from public, anon;
revoke all on function public.admin_revoke_family_invitation(uuid) from public, anon;
revoke all on function public.clear_family_device_push_token(uuid) from public, anon;
revoke all on function public.revoke_family_device(uuid, text) from public, anon;

grant execute on function public.redeem_family_invitation(text) to authenticated;
grant execute on function public.admin_set_family_status(uuid, text) to authenticated;
grant execute on function public.admin_verify_family_student_link(uuid) to authenticated;
grant execute on function public.admin_revoke_family_student_link(uuid, text) to authenticated;
grant execute on function public.admin_revoke_family_invitation(uuid) to authenticated;
grant execute on function public.clear_family_device_push_token(uuid) to authenticated;
grant execute on function public.revoke_family_device(uuid, text) to authenticated;
