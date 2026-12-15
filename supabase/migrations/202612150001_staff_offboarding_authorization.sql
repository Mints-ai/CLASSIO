begin;

-- School membership is independent of MFA assurance. Active administrators
-- need their own school and staff records at AAL1 to reach MFA enrollment.
create or replace function public.current_user_school_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select up.school_id
  from public.user_profiles up
  join public.schools s on s.id = up.school_id
  where up.id = auth.uid()
    and up.status = 'active'
    and s.status = 'active'
    and (
      (up.role = 'family' and not public.is_staff_only_pilot_mode())
      or (
        up.role in ('school_admin', 'teacher')
        and exists (
          select 1
          from public.school_staff ss
          where ss.school_id = up.school_id
            and ss.user_id = up.id
            and ss.staff_role = up.role
            and ss.is_active
        )
      )
    )
  limit 1;
$$;

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select up.role
  from public.user_profiles up
  join public.schools s on s.id = up.school_id
  where up.id = auth.uid()
    and up.status = 'active'
    and s.status = 'active'
    and (
      (up.role = 'family' and not public.is_staff_only_pilot_mode())
      or (
        up.role in ('school_admin', 'teacher')
        and exists (
          select 1
          from public.school_staff ss
          where ss.school_id = up.school_id
            and ss.user_id = up.id
            and ss.staff_role = up.role
            and ss.is_active
        )
      )
    )
  limit 1;
$$;

alter policy "User updates own display name" on public.user_profiles
  using (id = auth.uid() and status = 'active' and public.current_user_role() = role)
  with check (id = auth.uid() and status = 'active' and public.current_user_role() = role);

create or replace function public.admin_set_staff_active(
  p_school_id uuid,
  p_staff_id uuid,
  p_is_active boolean
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_staff public.school_staff%rowtype;
begin
  if not public.is_school_admin(p_school_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_is_active is null then
    raise exception 'Active flag is required' using errcode = '22023';
  end if;

  -- Serialize actor deactivation with invitation issuance. Lock staff before
  -- invitations, in a consistent order when two staff rows are involved.
  perform 1
  from public.school_staff ss
  where ss.school_id = p_school_id
    and (ss.user_id = auth.uid() or ss.id = p_staff_id)
  order by ss.id
  for update;

  if not public.is_school_admin(p_school_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select *
    into v_staff
  from public.school_staff ss
  where ss.school_id = p_school_id
    and ss.id = p_staff_id
  for update;

  if not found then
    raise exception 'Staff record not found' using errcode = 'P0002';
  end if;

  if not p_is_active and v_staff.user_id = auth.uid() then
    raise exception 'Administrators cannot deactivate their own account' using errcode = '22023';
  end if;

  update public.school_staff
     set is_active = p_is_active,
         updated_at = now()
   where id = v_staff.id
     and school_id = p_school_id;

  if not p_is_active then
    update public.staff_invitations
       set status = 'revoked',
           revoked_at = now(),
           revoked_by = auth.uid()
     where school_id = p_school_id
       and status = 'pending'
       and (
         staff_id = v_staff.id
         or (v_staff.staff_role = 'school_admin' and invited_by = v_staff.user_id)
       );
  end if;

  return true;
end;
$$;

create or replace function public.admin_issue_staff_invitation(
  p_school_id uuid,
  p_staff_id uuid,
  p_token_hash text,
  p_expires_hours integer default 72
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_staff public.school_staff%rowtype;
  v_inv_id uuid;
begin
  if not public.is_school_admin(p_school_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$'
     or p_expires_hours is null or p_expires_hours not between 1 and 336 then
    raise exception 'Invalid staff invitation parameters' using errcode = '22023';
  end if;

  -- Serialize actor deactivation with invitation issuance. Lock staff before
  -- invitations, in a consistent order when two staff rows are involved.
  perform 1
  from public.school_staff ss
  where ss.school_id = p_school_id
    and (ss.user_id = auth.uid() or ss.id = p_staff_id)
  order by ss.id
  for update;

  if not public.is_school_admin(p_school_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select *
    into v_staff
  from public.school_staff ss
  where ss.school_id = p_school_id
    and ss.id = p_staff_id
  for update;

  if not found then
    raise exception 'Staff record not found' using errcode = 'P0002';
  end if;

  if not v_staff.is_active then
    raise exception 'Cannot invite an inactive staff record' using errcode = 'P0005';
  end if;

  if v_staff.user_id is not null then
    raise exception 'Staff account is already linked to an active Auth login' using errcode = 'P0005';
  end if;

  update public.staff_invitations
     set status = 'revoked',
         revoked_at = now(),
         revoked_by = auth.uid()
   where school_id = p_school_id
     and staff_id = p_staff_id
     and status = 'pending';

  insert into public.staff_invitations (
    school_id,
    staff_id,
    staff_role,
    recipient_email,
    token_hash,
    status,
    invited_by,
    expires_at
  )
  values (
    p_school_id,
    v_staff.id,
    v_staff.staff_role,
    lower(btrim(v_staff.email)),
    p_token_hash,
    'pending',
    auth.uid(),
    now() + make_interval(hours => p_expires_hours)
  )
  returning id into v_inv_id;

  return v_inv_id;
end;
$$;

-- Reconcile pending invitations left by earlier offboarding. There is no
-- known revoking actor for these rows, so leave revoked_by null.
update public.staff_invitations i
   set status = 'revoked',
       revoked_at = now(),
       revoked_by = null
 where i.status = 'pending'
   and exists (
     select 1
     from public.school_staff ss
     where ss.school_id = i.school_id
       and not ss.is_active
       and (
         ss.id = i.staff_id
         or (ss.staff_role = 'school_admin' and ss.user_id = i.invited_by)
       )
   );

commit;
