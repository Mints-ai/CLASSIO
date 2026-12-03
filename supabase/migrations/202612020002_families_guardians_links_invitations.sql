-- ============================================================================
-- CLASSIO Migration 0002: Families, Guardians, Student Links, Invitations & Devices
-- ============================================================================
-- Hardened in Phase 1.2:
--   - SECURITY INVOKER immutability triggers (current_user reflects caller)
--   - Least-privilege column GRANTs on families, family_student_links,
--     family_invitations, and family_devices
--   - Trusted audit-identity & lifecycle-transition triggers
--   - Narrowly scoped SECURITY DEFINER helper for teacher guardian access
--     (enforces primary/emergency/pickup only; excludes custody_restricted)
--   - SHA-256 hex format & expiry checks on family_invitations
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Families (One Authenticated Account per Family)
-- ----------------------------------------------------------------------------
create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  family_code text not null,
  family_name text not null,
  status text not null default 'pending'
    check (status in ('pending', 'active', 'suspended', 'archived')),
  auth_user_id uuid unique,
  activated_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, family_code),
  unique (school_id, auth_user_id),
  foreign key (school_id, auth_user_id)
    references public.user_profiles(school_id, id) on delete restrict,
  foreign key (school_id, created_by)
    references public.user_profiles(school_id, id) on delete restrict,
  check (
    (status = 'pending' and auth_user_id is null and activated_at is null)
    or (status = 'active' and auth_user_id is not null and activated_at is not null)
    or (status in ('suspended', 'archived'))
  )
);

create index if not exists idx_families_school_status
  on public.families (school_id, status);

-- ----------------------------------------------------------------------------
-- 2. Family Guardians (Normalized Non-Login Contact Records)
-- ----------------------------------------------------------------------------
create table if not exists public.family_guardians (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  family_id uuid not null,
  relationship text not null check (relationship in ('father', 'mother', 'guardian', 'other')),
  full_name text not null,
  phone text,
  email text,
  is_primary_contact boolean not null default false,
  receives_notices boolean not null default true,
  consent_photos boolean not null default false,
  consent_recorded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, family_id, id),
  foreign key (school_id, family_id)
    references public.families(school_id, id) on delete cascade
);

create index if not exists idx_family_guardians_family
  on public.family_guardians (school_id, family_id);

-- ----------------------------------------------------------------------------
-- 3. Family–Student Links (Pending, Verified, Revoked)
-- ----------------------------------------------------------------------------
create table if not exists public.family_student_links (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  family_id uuid not null,
  student_id uuid not null,
  relationship_note text not null default '',
  status text not null default 'pending'
    check (status in ('pending', 'verified', 'revoked')),
  verified_by uuid,
  verified_at timestamptz,
  revoked_by uuid,
  revoked_at timestamptz,
  revocation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, family_id, id),
  foreign key (school_id, family_id)
    references public.families(school_id, id) on delete cascade,
  foreign key (school_id, student_id)
    references public.students(school_id, id) on delete cascade,
  foreign key (school_id, verified_by)
    references public.user_profiles(school_id, id) on delete restrict,
  foreign key (school_id, revoked_by)
    references public.user_profiles(school_id, id) on delete restrict,
  check (
    (status = 'pending' and verified_at is null and verified_by is null and revoked_at is null and revoked_by is null)
    or (status = 'verified' and verified_at is not null and verified_by is not null and revoked_at is null and revoked_by is null)
    or (status = 'revoked' and revoked_at is not null and revoked_by is not null)
  )
);

create unique index if not exists idx_family_student_links_no_dup_active_pending
  on public.family_student_links (school_id, family_id, student_id)
  where status in ('pending', 'verified');

create index if not exists idx_family_student_links_student
  on public.family_student_links (school_id, student_id, status);

-- ----------------------------------------------------------------------------
-- 4. Student Guardian Links (Child-Specific Contacts)
-- ----------------------------------------------------------------------------
create table if not exists public.student_guardian_links (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  student_id uuid not null,
  family_id uuid not null,
  guardian_id uuid not null,
  contact_role text not null default 'primary'
    check (contact_role in ('primary', 'emergency', 'pickup', 'custody_restricted', 'other')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  unique (school_id, student_id, guardian_id, contact_role),
  foreign key (school_id, student_id)
    references public.students(school_id, id) on delete cascade,
  foreign key (school_id, family_id, guardian_id)
    references public.family_guardians(school_id, family_id, id) on delete cascade
);

create or replace function public.enforce_student_guardian_link_consistency()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1
    from public.family_student_links fsl
    where fsl.school_id = new.school_id
      and fsl.family_id = new.family_id
      and fsl.student_id = new.student_id
      and fsl.status in ('pending', 'verified')
  ) then
    raise exception 'Guardian link requires a pending or verified family_student_links record for this student'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger trg_student_guardian_links_consistency
  before insert or update on public.student_guardian_links
  for each row
  execute function public.enforce_student_guardian_link_consistency();

-- ----------------------------------------------------------------------------
-- 5. Family Invitations (Recipient-Bound, SHA-256 Token Hash, Single-Use)
-- ----------------------------------------------------------------------------
create table if not exists public.family_invitations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  family_id uuid not null,
  family_student_link_id uuid not null,
  recipient_channel text not null check (recipient_channel in ('email', 'phone')),
  recipient_email text,
  recipient_phone text,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'revoked', 'expired')),
  invited_by uuid not null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by_user_id uuid,
  revoked_by uuid,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > created_at),
  foreign key (school_id, family_id)
    references public.families(school_id, id) on delete cascade,
  foreign key (school_id, family_id, family_student_link_id)
    references public.family_student_links(school_id, family_id, id) on delete restrict,
  foreign key (school_id, invited_by)
    references public.user_profiles(school_id, id) on delete restrict,
  foreign key (school_id, accepted_by_user_id)
    references public.user_profiles(school_id, id) on delete restrict,
  foreign key (school_id, revoked_by)
    references public.user_profiles(school_id, id) on delete restrict,
  check (
    (recipient_channel = 'email' and recipient_email is not null and length(trim(recipient_email)) > 3)
    or (recipient_channel = 'phone' and recipient_phone is not null and length(trim(recipient_phone)) > 5)
  ),
  check (
    (status = 'pending' and accepted_at is null and accepted_by_user_id is null and revoked_at is null and revoked_by is null)
    or (status = 'accepted' and accepted_at is not null and accepted_by_user_id is not null and revoked_at is null)
    or (status = 'revoked' and revoked_at is not null and revoked_by is not null)
    or (status = 'expired')
  )
);

create unique index if not exists idx_family_invitations_one_pending_per_family
  on public.family_invitations (school_id, family_id)
  where status = 'pending';

-- Cascade cleanup when a family_student_links row is revoked
create or replace function public.cleanup_on_family_link_revocation()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.status <> 'revoked' and new.status = 'revoked' then
    delete from public.student_guardian_links
     where school_id = new.school_id
       and family_id = new.family_id
       and student_id = new.student_id;

    update public.family_invitations
       set status = 'revoked',
           revoked_by = new.revoked_by,
           revoked_at = coalesce(new.revoked_at, now())
     where school_id = new.school_id
       and family_id = new.family_id
       and family_student_link_id = new.id
       and status = 'pending';
  end if;
  return new;
end;
$$;

create trigger trg_family_student_links_revocation_cleanup
  after update on public.family_student_links
  for each row
  execute function public.cleanup_on_family_link_revocation();

-- ----------------------------------------------------------------------------
-- 6. Family Devices (Device Registration + Revocation Tracking)
-- ----------------------------------------------------------------------------
create table if not exists public.family_devices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  family_id uuid not null,
  auth_user_id uuid not null,
  device_identifier text not null,
  device_name text not null,
  platform text not null check (platform in ('ios', 'android', 'web')),
  push_token text,
  session_id uuid,
  revoked_at timestamptz,
  revoked_by uuid,
  revoked_reason text,
  last_active_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (school_id, family_id, device_identifier),
  foreign key (school_id, family_id)
    references public.families(school_id, id) on delete cascade,
  foreign key (school_id, auth_user_id)
    references public.user_profiles(school_id, id) on delete cascade,
  foreign key (school_id, revoked_by)
    references public.user_profiles(school_id, id) on delete restrict
);

-- ----------------------------------------------------------------------------
-- 7. SECURITY INVOKER Immutability & Trusted Audit/Lifecycle Triggers
-- ----------------------------------------------------------------------------
create or replace function public.enforce_family_insert_defaults()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.status <> 'pending' or new.auth_user_id is not null or new.activated_at is not null then
      raise exception 'Direct insertion of pre-activated or bound families is prohibited'
        using errcode = '42501';
    end if;
    new.created_by := auth.uid();
  end if;
  return new;
end;
$$;

create trigger trg_families_insert_defaults
  before insert on public.families
  for each row
  execute function public.enforce_family_insert_defaults();

create or replace function public.prevent_sensitive_family_mutation()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  -- SECURITY INVOKER: current_user is 'authenticated'/'anon' for direct client
  -- calls, and 'postgres'/'supabase_admin' inside trusted SECURITY DEFINER RPCs.
  if current_user in ('authenticated', 'anon') then
    if new.id is distinct from old.id
       or new.school_id is distinct from old.school_id
       or new.auth_user_id is distinct from old.auth_user_id
       or new.status is distinct from old.status
       or new.activated_at is distinct from old.activated_at
       or new.created_by is distinct from old.created_by then
      raise exception 'Direct client modification of sensitive family identity/status fields is prohibited'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_families_immutable
  before update on public.families
  for each row
  execute function public.prevent_sensitive_family_mutation();

create or replace function public.enforce_family_student_link_lifecycle()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if current_user in ('authenticated', 'anon') then
      if new.status <> 'pending' or new.verified_by is not null or new.verified_at is not null
         or new.revoked_by is not null or new.revoked_at is not null then
        raise exception 'Direct client insertion of pre-verified or pre-revoked links is prohibited'
          using errcode = '42501';
      end if;
    end if;
    return new;
  end if;

  -- UPDATE lifecycle transitions (enforced for all callers)
  if new.id is distinct from old.id
     or new.school_id is distinct from old.school_id
     or new.family_id is distinct from old.family_id
     or new.student_id is distinct from old.student_id then
    raise exception 'Cannot change immutable family_student_links identity fields'
      using errcode = '42501';
  end if;

  if old.status = 'revoked' and new.status is distinct from 'revoked' then
    raise exception 'Revoked family-student relationships cannot be restored'
      using errcode = 'P0006';
  end if;

  if old.status = 'verified' and new.status = 'pending' then
    raise exception 'Verified family-student relationships cannot revert to pending'
      using errcode = 'P0006';
  end if;

  if current_user in ('authenticated', 'anon') then
    if new.status is distinct from old.status
       or new.verified_by is distinct from old.verified_by
       or new.verified_at is distinct from old.verified_at
       or new.revoked_by is distinct from old.revoked_by
       or new.revoked_at is distinct from old.revoked_at then
      raise exception 'Use trusted administrative RPCs to verify or revoke family-student relationships'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

create trigger trg_family_student_links_lifecycle
  before insert or update on public.family_student_links
  for each row
  execute function public.enforce_family_student_link_lifecycle();

create or replace function public.enforce_family_invitation_integrity()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if current_user in ('authenticated', 'anon') then
      if new.status <> 'pending'
         or new.accepted_at is not null or new.accepted_by_user_id is not null
         or new.revoked_at is not null or new.revoked_by is not null then
        raise exception 'Direct insertion of non-pending invitations is prohibited'
          using errcode = '42501';
      end if;
      new.invited_by := auth.uid();
    end if;
    return new;
  end if;

  if current_user in ('authenticated', 'anon') then
    raise exception 'Direct client updates to family_invitations are prohibited; use trusted RPCs'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger trg_family_invitations_integrity
  before insert or update on public.family_invitations
  for each row
  execute function public.enforce_family_invitation_integrity();

create or replace function public.prevent_sensitive_device_mutation()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.id is distinct from old.id
       or new.school_id is distinct from old.school_id
       or new.family_id is distinct from old.family_id
       or new.auth_user_id is distinct from old.auth_user_id
       or new.device_identifier is distinct from old.device_identifier
       or new.session_id is distinct from old.session_id
       or new.revoked_at is distinct from old.revoked_at
       or new.revoked_by is distinct from old.revoked_by
       or new.revoked_reason is distinct from old.revoked_reason then
      raise exception 'Direct client modification of device identity, session_id, or revocation fields is prohibited'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_family_devices_immutable
  before update on public.family_devices
  for each row
  execute function public.prevent_sensitive_device_mutation();

-- ----------------------------------------------------------------------------
-- 8. Hardened Family & Teacher-Guardian Authorization Helpers
-- ----------------------------------------------------------------------------
create or replace function public.current_active_family_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select f.id
  from public.schools s
  join public.families f
    on f.school_id = s.id
  join public.user_profiles up
    on up.id = f.auth_user_id
   and up.school_id = f.school_id
  where s.status = 'active'
    and f.auth_user_id = auth.uid()
    and f.status = 'active'
    and up.role = 'family'
    and up.status = 'active'
  limit 1;
$$;

create or replace function public.is_verified_family_for_student(p_school_id uuid, p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.schools s
    join public.families f
      on f.school_id = s.id
    join public.user_profiles up
      on up.id = f.auth_user_id
     and up.school_id = f.school_id
    join public.family_student_links fsl
      on fsl.school_id = f.school_id
     and fsl.family_id = f.id
    where s.id = p_school_id
      and s.status = 'active'
      and f.auth_user_id = auth.uid()
      and f.status = 'active'
      and up.role = 'family'
      and up.status = 'active'
      and fsl.student_id = p_student_id
      and fsl.status = 'verified'
  );
$$;

-- Narrowly scoped helper for teacher access to guardian contacts:
--   - Requires verified family_student_links for an active student assigned to this teacher.
--   - Enforces primary/emergency/pickup contact restriction (excludes non-primary/custody_restricted).
create or replace function public.is_teacher_authorized_for_guardian(
  p_school_id uuid,
  p_family_id uuid,
  p_guardian_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.family_guardians fg
    join public.family_student_links fsl
      on fsl.school_id = fg.school_id
     and fsl.family_id = fg.family_id
     and fsl.status = 'verified'
    where fg.school_id = p_school_id
      and fg.family_id = p_family_id
      and fg.id = p_guardian_id
      and public.is_teacher_for_student(fsl.school_id, fsl.student_id)
      and not exists (
        select 1
        from public.student_guardian_links sgl_r
        where sgl_r.school_id = fg.school_id
          and sgl_r.student_id = fsl.student_id
          and sgl_r.family_id = fg.family_id
          and sgl_r.guardian_id = fg.id
          and sgl_r.contact_role = 'custody_restricted'
      )
      and (
        fg.is_primary_contact = true
        or exists (
          select 1
          from public.student_guardian_links sgl
          where sgl.school_id = fg.school_id
            and sgl.student_id = fsl.student_id
            and sgl.family_id = fg.family_id
            and sgl.guardian_id = fg.id
            and sgl.contact_role in ('primary', 'emergency', 'pickup')
        )
      )
  );
$$;

-- Narrowly scoped projection RPC for teacher access to student contacts:
--   - Requires active assigned teacher for the student (is_teacher_for_student).
--   - Requires verified family_student_links.
--   - Excludes any guardian with a conflicting 'custody_restricted' link.
--   - Omits private safeguarding notes (student_guardian_links.notes).
create or replace function public.get_teacher_student_contacts(
  p_school_id uuid,
  p_student_id uuid
)
returns table (
  guardian_id uuid,
  full_name text,
  relationship text,
  phone text,
  contact_role text,
  is_primary_contact boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select distinct
    fg.id as guardian_id,
    fg.full_name,
    fg.relationship,
    fg.phone,
    coalesce(sgl.contact_role, case when fg.is_primary_contact then 'primary' else 'other' end) as contact_role,
    fg.is_primary_contact
  from public.family_student_links fsl
  join public.families f
    on f.school_id = fsl.school_id
   and f.id = fsl.family_id
   and f.status = 'active'
  join public.family_guardians fg
    on fg.school_id = fsl.school_id
   and fg.family_id = fsl.family_id
  left join public.student_guardian_links sgl
    on sgl.school_id = fg.school_id
   and sgl.student_id = fsl.student_id
   and sgl.family_id = fg.family_id
   and sgl.guardian_id = fg.id
  where fsl.school_id = p_school_id
    and fsl.student_id = p_student_id
    and fsl.status = 'verified'
    and public.is_teacher_for_student(p_school_id, p_student_id)
    and not exists (
      select 1
      from public.student_guardian_links sgl_r
      where sgl_r.school_id = fg.school_id
        and sgl_r.student_id = fsl.student_id
        and sgl_r.guardian_id = fg.id
        and sgl_r.contact_role = 'custody_restricted'
    )
    and (
      fg.is_primary_contact = true
      or sgl.contact_role in ('primary', 'emergency', 'pickup')
    );
$$;

revoke all on function public.enforce_student_guardian_link_consistency() from public, anon, authenticated;
revoke all on function public.cleanup_on_family_link_revocation() from public, anon, authenticated;
revoke all on function public.enforce_family_insert_defaults() from public, anon, authenticated;
revoke all on function public.prevent_sensitive_family_mutation() from public, anon, authenticated;
revoke all on function public.enforce_family_student_link_lifecycle() from public, anon, authenticated;
revoke all on function public.enforce_family_invitation_integrity() from public, anon, authenticated;
revoke all on function public.prevent_sensitive_device_mutation() from public, anon, authenticated;
revoke all on function public.current_active_family_id() from public, anon;
revoke all on function public.is_verified_family_for_student(uuid, uuid) from public, anon;
revoke all on function public.is_teacher_authorized_for_guardian(uuid, uuid, uuid) from public, anon;
revoke all on function public.get_teacher_student_contacts(uuid, uuid) from public, anon;

grant execute on function public.current_active_family_id() to authenticated;
grant execute on function public.is_verified_family_for_student(uuid, uuid) to authenticated;
grant execute on function public.is_teacher_authorized_for_guardian(uuid, uuid, uuid) to authenticated;
grant execute on function public.get_teacher_student_contacts(uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 9. Least-Privilege Column Grants & Restrictive Row-Level Security
-- ----------------------------------------------------------------------------
revoke all on public.families from anon, authenticated;
revoke all on public.family_guardians from anon, authenticated;
revoke all on public.family_student_links from anon, authenticated;
revoke all on public.student_guardian_links from anon, authenticated;
revoke all on public.family_invitations from anon, authenticated;
revoke all on public.family_devices from anon, authenticated;

grant select on public.families to authenticated;
grant insert (id, school_id, family_code, family_name) on public.families to authenticated;
grant update (family_code, family_name) on public.families to authenticated;

grant select, insert, update, delete on public.family_guardians to authenticated;

grant select on public.family_student_links to authenticated;
grant insert (id, school_id, family_id, student_id, relationship_note) on public.family_student_links to authenticated;
grant update (relationship_note) on public.family_student_links to authenticated;

grant select, insert, update, delete on public.student_guardian_links to authenticated;

grant select on public.family_invitations to authenticated;
grant insert (id, school_id, family_id, family_student_link_id, recipient_channel, recipient_email, recipient_phone, token_hash, expires_at)
  on public.family_invitations to authenticated;

grant select on public.family_devices to authenticated;
grant insert (id, school_id, family_id, auth_user_id, device_identifier, device_name, platform, push_token)
  on public.family_devices to authenticated;
grant update (device_name, platform, push_token, last_active_at)
  on public.family_devices to authenticated;

alter table public.families enable row level security;
alter table public.family_guardians enable row level security;
alter table public.family_student_links enable row level security;
alter table public.student_guardian_links enable row level security;
alter table public.family_invitations enable row level security;
alter table public.family_devices enable row level security;

-- families
create policy "School admin manages pending and existing family metadata" on public.families
  for all to authenticated
  using (public.is_school_admin(school_id))
  with check (public.is_school_admin(school_id));

create policy "Active family reads own family" on public.families
  for select to authenticated
  using (id = public.current_active_family_id());

-- family_guardians
create policy "School admin manages family guardians" on public.family_guardians
  for all to authenticated
  using (public.is_school_admin(school_id))
  with check (public.is_school_admin(school_id));

create policy "Teacher reads authorized primary/emergency guardians" on public.family_guardians
  for select to authenticated
  using (public.is_teacher_authorized_for_guardian(school_id, family_id, id));

create policy "Active family reads own guardians" on public.family_guardians
  for select to authenticated
  using (family_id = public.current_active_family_id());

-- family_student_links
create policy "School admin manages family student links" on public.family_student_links
  for all to authenticated
  using (public.is_school_admin(school_id))
  with check (public.is_school_admin(school_id));

create policy "Active family reads own verified student links" on public.family_student_links
  for select to authenticated
  using (
    family_id = public.current_active_family_id()
    and status = 'verified'
  );

-- student_guardian_links (Teachers use get_teacher_student_contacts() RPC so private safeguarding notes are never exposed)
create policy "School admin manages student guardian links" on public.student_guardian_links
  for all to authenticated
  using (public.is_school_admin(school_id))
  with check (public.is_school_admin(school_id));

create policy "Active family reads own verified student guardian links" on public.student_guardian_links
  for select to authenticated
  using (
    family_id = public.current_active_family_id()
    and public.is_verified_family_for_student(school_id, student_id)
  );

-- family_invitations
create policy "School admin reads and creates family invitations" on public.family_invitations
  for all to authenticated
  using (public.is_school_admin(school_id))
  with check (public.is_school_admin(school_id));

-- family_devices
create policy "School admin reads family devices" on public.family_devices
  for select to authenticated
  using (public.is_school_admin(school_id));

create policy "Active family reads own devices" on public.family_devices
  for select to authenticated
  using (family_id = public.current_active_family_id() and auth_user_id = auth.uid());

create policy "Active family registers own device" on public.family_devices
  for insert to authenticated
  with check (
    family_id = public.current_active_family_id()
    and auth_user_id = auth.uid()
    and revoked_at is null
    and revoked_by is null
    and revoked_reason is null
    and session_id is null
  );

create policy "Active family updates own non-revoked device metadata" on public.family_devices
  for update to authenticated
  using (
    family_id = public.current_active_family_id()
    and auth_user_id = auth.uid()
    and revoked_at is null
  )
  with check (
    family_id = public.current_active_family_id()
    and auth_user_id = auth.uid()
  );

-- Add family read policies to students & student_enrollments
create policy "Active family reads verified linked students" on public.students
  for select to authenticated
  using (public.is_verified_family_for_student(school_id, id));

create policy "Active family reads verified student enrollments" on public.student_enrollments
  for select to authenticated
  using (public.is_verified_family_for_student(school_id, student_id));
