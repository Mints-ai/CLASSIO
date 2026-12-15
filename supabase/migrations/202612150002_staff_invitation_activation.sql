begin;

create schema staff_activation;
revoke all on schema staff_activation from public, anon, authenticated;

create table staff_activation.deliveries (
  invitation_id uuid primary key references public.staff_invitations(id),
  staff_id uuid not null references public.school_staff(id),
  request_id uuid not null,
  claim uuid not null unique,
  birth_marker uuid not null default gen_random_uuid() unique,
  state text not null check (state in ('sending', 'sent', 'failed')),
  attempts integer not null default 1,
  attempted_at timestamptz not null default clock_timestamp(),
  unique (staff_id, request_id)
);

create table staff_activation.identities (
  user_id uuid primary key references auth.users(id) on delete cascade,
  staff_id uuid not null unique references public.school_staff(id),
  password_set_at timestamptz
);

create function public.admin_begin_staff_invitation_delivery(
  p_school_id uuid, p_staff_id uuid, p_request_id uuid, p_token_hash text
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp
as $$
declare
  delivery staff_activation.deliveries%rowtype;
  invite_id uuid;
begin
  if not public.is_school_admin(p_school_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  perform 1 from public.school_staff s
    where s.school_id = p_school_id and (s.user_id = auth.uid() or s.id = p_staff_id)
    order by s.id for update;

  if not public.is_school_admin(p_school_id) or not exists (
    select 1 from public.school_staff s where s.id = p_staff_id and s.school_id = p_school_id
      and s.is_active and s.user_id is null
  ) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select d.* into delivery from staff_activation.deliveries d
    where d.staff_id = p_staff_id and d.request_id = p_request_id for update;
  if found then
    if not exists (
      select 1 from public.staff_invitations i where i.id = delivery.invitation_id
        and i.status = 'pending' and i.expires_at > now() and i.token_hash = p_token_hash
    ) then
      return jsonb_build_object('state', 'closed');
    end if;
    if delivery.state = 'sent' or (delivery.state = 'sending' and
        delivery.attempted_at > clock_timestamp() - interval '2 minutes') then
      return jsonb_build_object('state', delivery.state);
    end if;
    update staff_activation.deliveries set state = 'sending', claim = gen_random_uuid(),
      attempts = attempts + 1, attempted_at = clock_timestamp()
      where invitation_id = delivery.invitation_id returning * into delivery;
  else
    if exists (
      select 1 from staff_activation.deliveries d join public.staff_invitations i on i.id = d.invitation_id
      where d.staff_id = p_staff_id and i.status = 'pending' and d.state = 'sending'
        and d.attempted_at > clock_timestamp() - interval '2 minutes'
    ) then
      return jsonb_build_object('state', 'sending');
    end if;
    invite_id := public.admin_issue_staff_invitation(p_school_id, p_staff_id, p_token_hash);
    insert into staff_activation.deliveries (invitation_id, staff_id, request_id, claim, state)
      values (invite_id, p_staff_id, p_request_id, gen_random_uuid(), 'sending') returning * into delivery;
  end if;

  return jsonb_build_object('state', 'claimed', 'claim', delivery.claim);
end;
$$;

-- Shared eligibility check for delivery and confirmation. Redemption still
-- takes the staff and invitation locks and revalidates the relationship.
create function staff_activation.is_pending(p_invite public.staff_invitations)
returns boolean language sql stable set search_path = pg_catalog, pg_temp
as $$
  select p_invite.status = 'pending' and p_invite.expires_at > now()
    and exists (select 1 from public.schools s where s.id = p_invite.school_id and s.status = 'active')
    and exists (select 1 from public.school_staff s where s.id = p_invite.staff_id
      and s.school_id = p_invite.school_id and s.is_active and s.user_id is null
      and s.staff_role = p_invite.staff_role and lower(s.email) = lower(p_invite.recipient_email))
    and exists (select 1 from public.school_staff s join public.user_profiles p on p.id = s.user_id
      where s.user_id = p_invite.invited_by and s.school_id = p_invite.school_id
        and s.staff_role = 'school_admin' and s.is_active
        and p.school_id = s.school_id and p.role = s.staff_role and p.status = 'active');
$$;

create function public.staff_invitation_delivery_context(p_claim uuid)
returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp
as $$
  select jsonb_build_object('email', i.recipient_email, 'user_id', u.id,
    'managed', m.staff_id = d.staff_id, 'other_staff', m.staff_id <> d.staff_id,
    'birth_marker', d.birth_marker,
    'confirmed', u.email_confirmed_at is not null,
    'password_set', m.password_set_at is not null,
    'conflict', exists (select 1 from public.families f where f.auth_user_id = u.id)
      or exists (select 1 from public.school_staff s where s.user_id = u.id and s.id <> d.staff_id)
      or exists (select 1 from public.user_profiles p where p.id = u.id
        and (p.school_id <> i.school_id or p.role <> i.staff_role)))
  from staff_activation.deliveries d join public.staff_invitations i on i.id = d.invitation_id
  left join auth.users u on lower(u.email) = lower(i.recipient_email) and not u.is_sso_user
  left join staff_activation.identities m on m.user_id = u.id
  where d.claim = p_claim and d.state = 'sending' and staff_activation.is_pending(i);
$$;

create function public.finish_staff_invitation_delivery(p_claim uuid, p_sent boolean)
returns boolean language sql security definer set search_path = pg_catalog, pg_temp
as $$
  with finished as (
    update staff_activation.deliveries set state = case when p_sent then 'sent' else 'failed' end
      where claim = p_claim and state = 'sending' returning 1
  ) select exists (select 1 from finished);
$$;

-- The Auth invite API can insert a passwordless identity with user metadata.
-- Only the delivery service can read the random marker before insertion. Never
-- infer account provenance from subsequent metadata updates.
create function staff_activation.bind_identity() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp
as $$
declare
  target uuid;
begin
  if not (coalesce(new.raw_user_meta_data, '{}'::jsonb) ? 'classio_staff_birth') then
    return new;
  end if;
  select d.staff_id into target from staff_activation.deliveries d
    join public.staff_invitations i on i.id = d.invitation_id
    where d.birth_marker::text = new.raw_user_meta_data ->> 'classio_staff_birth'
      and d.state = 'sending' and lower(new.email) = lower(i.recipient_email)
      and staff_activation.is_pending(i);
  if target is null or new.email_confirmed_at is not null or coalesce(new.encrypted_password, '') <> '' then
    raise exception 'Invalid staff identity provisioning' using errcode = '42501';
  end if;
  insert into staff_activation.identities (user_id, staff_id) values (new.id, target);
  return new;
end;
$$;

create trigger classio_bind_staff_identity after insert on auth.users
  for each row execute function staff_activation.bind_identity();

create function staff_activation.guard_initial_password() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp
as $$
declare
  identity staff_activation.identities%rowtype;
begin
  if old.encrypted_password is not distinct from new.encrypted_password then return new; end if;
  select m.* into identity from staff_activation.identities m
    join public.school_staff s on s.id = m.staff_id where m.user_id = old.id and s.user_id is null;
  if not found then return new; end if;

  if identity.password_set_at is not null or coalesce(new.encrypted_password, '') = '' or not exists (
    select 1 from public.staff_invitations i join staff_activation.deliveries d on d.invitation_id = i.id
    where i.staff_id = identity.staff_id and lower(i.recipient_email) = lower(old.email)
      and staff_activation.is_pending(i)
  ) then
    raise exception 'Initial staff password update is not available' using errcode = '42501';
  end if;
  -- GoTrue may store an internal random password before it confirms an email.
  -- Only a later password change on the already confirmed account counts.
  if old.email_confirmed_at is null then
    if old.invited_at is null or coalesce(old.encrypted_password, '') <> '' then
      raise exception 'Initial staff password update is not available' using errcode = '42501';
    end if;
  else
    update staff_activation.identities set password_set_at = clock_timestamp() where user_id = old.id;
  end if;
  return new;
end;
$$;

create trigger classio_guard_initial_staff_password before update of encrypted_password on auth.users
  for each row execute function staff_activation.guard_initial_password();

create function staff_activation.require_password_for_redemption() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp
as $$
begin
  if new.status = 'accepted' and old.status <> 'accepted' and exists (
    select 1 from staff_activation.identities m
    where m.user_id = new.accepted_by_user_id
      and (m.staff_id <> new.staff_id or m.password_set_at is null)
  ) then
    raise exception 'Staff must complete initial password setup' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger classio_require_initial_staff_password before update of status on public.staff_invitations
  for each row execute function staff_activation.require_password_for_redemption();

create function public.check_staff_invitation_confirmation(p_token text, p_proof text, p_type text)
returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp
as $$
  select p_token ~ '^[0-9a-f]{64}$' and length(p_proof) between 32 and 128 and exists (
    select 1 from public.staff_invitations i
    join staff_activation.deliveries d on d.invitation_id = i.id
    join staff_activation.identities m on m.staff_id = i.staff_id
    join auth.users u on u.id = m.user_id and lower(u.email) = lower(i.recipient_email)
    where i.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
      and staff_activation.is_pending(i)
      and case p_type when 'invite' then u.confirmation_token = p_proof and u.email_confirmed_at is null
        when 'magiclink' then u.recovery_token = p_proof and u.email_confirmed_at is not null
          and m.password_set_at is null else false end
  );
$$;

create function public.staff_invitation_activation_state(p_token text)
returns text language sql stable security definer set search_path = pg_catalog, pg_temp
as $$
  select case when m.user_id is not null and m.password_set_at is null
    then 'password_required' else 'ready' end
  from public.staff_invitations i join auth.users u on u.id = auth.uid()
  left join staff_activation.identities m on m.user_id = u.id
  where p_token ~ '^[0-9a-f]{64}$' and i.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
    and u.email_confirmed_at is not null and lower(u.email) = lower(i.recipient_email)
    and staff_activation.is_pending(i) and (m.user_id is null or m.staff_id = i.staff_id)
    and not exists (select 1 from public.families f where f.auth_user_id = u.id)
    and not exists (select 1 from public.school_staff s where s.user_id = u.id and s.id <> i.staff_id)
    and not exists (select 1 from public.user_profiles p where p.id = u.id
      and (p.school_id <> i.school_id or p.role <> i.staff_role));
$$;

revoke all on all functions in schema staff_activation from public, anon, authenticated;
revoke all on function public.admin_begin_staff_invitation_delivery(uuid, uuid, uuid, text),
  public.staff_invitation_activation_state(text) from public, anon;
grant execute on function public.admin_begin_staff_invitation_delivery(uuid, uuid, uuid, text),
  public.staff_invitation_activation_state(text) to authenticated;
revoke all on function public.check_staff_invitation_confirmation(text, text, text) from public;
grant execute on function public.check_staff_invitation_confirmation(text, text, text) to anon, authenticated;
revoke all on function public.staff_invitation_delivery_context(uuid),
  public.finish_staff_invitation_delivery(uuid, boolean) from public, anon, authenticated;
grant execute on function public.staff_invitation_delivery_context(uuid),
  public.finish_staff_invitation_delivery(uuid, boolean) to service_role;

commit;
