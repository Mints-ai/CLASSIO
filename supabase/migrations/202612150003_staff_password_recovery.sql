begin;

create schema staff_recovery;
revoke all on schema staff_recovery from public, anon, authenticated;

create table staff_recovery.budgets (
  bucket text primary key,
  attempts integer not null,
  expires_at timestamptz not null
);
create index on staff_recovery.budgets (expires_at);

create table staff_recovery.resets (
  session_id uuid primary key,
  user_id uuid not null,
  claim uuid not null,
  expires_at timestamptz not null
);
create index on staff_recovery.resets (expires_at);

-- Share the send budget across all app instances, including requests for
-- unknown addresses. Store only a keyed digest supplied by the server.
create function public.staff_recovery_take_budget(p_recipient_key text)
returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp
as $$
declare
  instant timestamptz := clock_timestamp();
begin
  if p_recipient_key is null or p_recipient_key !~ '^[a-f0-9]{64}$' then return false; end if;

  insert into staff_recovery.budgets as b (bucket, attempts, expires_at)
    values ('global', 1, instant + interval '1 minute')
    on conflict (bucket) do update set
      attempts = case when b.expires_at <= instant then 1 else b.attempts + 1 end,
      expires_at = case when b.expires_at <= instant then excluded.expires_at else b.expires_at end
    where b.expires_at <= instant or b.attempts < 20;
  if not found then return false; end if;

  delete from staff_recovery.budgets where expires_at < instant - interval '1 hour';
  insert into staff_recovery.budgets as b (bucket, attempts, expires_at)
    values (p_recipient_key, 1, instant + interval '90 seconds')
    on conflict (bucket) do update set attempts = 1, expires_at = excluded.expires_at
    where b.expires_at <= instant;
  return found;
end;
$$;

-- The request has no user session. The callback and reset pass the verified
-- provider user ID as well as the email, binding them to the same account.
create function public.staff_recovery_eligibility(p_email text, p_user_id uuid default null)
returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp
as $$
  select jsonb_build_object('id', u.id, 'role', p.role, 'school_id', p.school_id)
  from auth.users u
  join public.user_profiles p on p.id = u.id and p.status = 'active'
  join public.schools s on s.id = p.school_id and s.status = 'active'
  join public.school_staff m on m.user_id = u.id and m.school_id = s.id
    and m.staff_role = p.role and m.is_active
  where lower(u.email) = p_email and (p_user_id is null or u.id = p_user_id)
    and u.email_confirmed_at is not null and coalesce(u.encrypted_password, '') <> ''
    and not u.is_sso_user and not u.is_anonymous
    and (u.banned_until is null or u.banned_until <= now())
    and (p.role = 'teacher' or (p.role = 'school_admin' and exists (
      select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified' and f.factor_type = 'totp'
    )));
$$;

-- Consume a verified recovery session once. The server can release its own
-- claim if the provider definitively rejects a password without storing it.
create function public.staff_recovery_claim_reset(
  p_session_id uuid, p_user_id uuid, p_school_id uuid, p_claim uuid, p_release boolean
)
returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp
as $$
begin
  if p_release then
    delete from staff_recovery.resets where session_id = p_session_id and user_id = p_user_id and claim = p_claim;
    return found;
  end if;
  if not exists (
    select 1 from auth.sessions s join auth.users u on u.id = s.user_id
    where s.id = p_session_id and s.user_id = p_user_id
      and public.staff_recovery_eligibility(lower(u.email), u.id) ->> 'school_id' = p_school_id::text
  ) then
    return false;
  end if;
  delete from staff_recovery.resets where expires_at < clock_timestamp();
  insert into staff_recovery.resets values (p_session_id, p_user_id, p_claim, clock_timestamp() + interval '30 minutes')
    on conflict (session_id) do nothing;
  return found;
end;
$$;

revoke all on function public.staff_recovery_take_budget(text), public.staff_recovery_eligibility(text, uuid),
  public.staff_recovery_claim_reset(uuid, uuid, uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.staff_recovery_take_budget(text), public.staff_recovery_eligibility(text, uuid),
  public.staff_recovery_claim_reset(uuid, uuid, uuid, uuid, boolean) to service_role;

commit;
