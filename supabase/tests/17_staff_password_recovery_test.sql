begin;

-- Seed users have no passwords. Supply synthetic password evidence locally.
update auth.users set encrypted_password = extensions.crypt('synthetic-recovery-fixture', extensions.gen_salt('bf'))
where id in ('10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000004');

do $$
begin
  if has_function_privilege('anon', 'public.staff_recovery_eligibility(text, uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.staff_recovery_eligibility(text, uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.staff_recovery_take_budget(text)', 'execute')
     or has_function_privilege('authenticated', 'public.staff_recovery_claim_reset(uuid, uuid, uuid, uuid, boolean)', 'execute') then
    raise exception 'Recovery operations are accessible through the public client';
  end if;
  if public.staff_recovery_eligibility('teacher1@sunrise.example.edu') ->> 'role' is distinct from 'teacher'
     or public.staff_recovery_eligibility('unknown@example.test') is not null
     or public.staff_recovery_eligibility('nair.family@example.com') is not null
     or public.staff_recovery_eligibility('teacher1@sunrise.example.edu', '10000000-0000-0000-0000-000000000004') is not null
     or public.staff_recovery_eligibility('admin1@sunrise.example.edu') is not null then
    raise exception 'Recovery eligibility did not distinguish active teachers from other identities';
  end if;
end $$;

insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
values ('a2215b5e-5f15-4354-85b9-65c9f65e08d1', '10000000-0000-0000-0000-000000000001', 'totp', 'verified', now(), now());

do $$
begin
  if public.staff_recovery_eligibility('admin1@sunrise.example.edu') ->> 'role' is distinct from 'school_admin' then
    raise exception 'Verified administrator is not eligible to start recovery';
  end if;
  update public.school_staff set is_active = false where user_id = '10000000-0000-0000-0000-000000000002';
  if public.staff_recovery_eligibility('teacher1@sunrise.example.edu') is not null then
    raise exception 'Offboarded staff remain eligible';
  end if;
end $$;

set local role service_role;
do $$
begin
  if not public.staff_recovery_take_budget(repeat('e', 64))
     or public.staff_recovery_take_budget(repeat('e', 64))
     or public.staff_recovery_take_budget('invalid') then
    raise exception 'Per-recipient cooldown is missing';
  end if;
  for i in 3..20 loop
    if not public.staff_recovery_take_budget(lpad(to_hex(i), 64, '0')) then
      raise exception 'Global budget was exhausted prematurely';
    end if;
  end loop;
  if public.staff_recovery_take_budget(repeat('f', 64)) then
    raise exception 'Distinct recipient bypassed the global request cap';
  end if;
end $$;

reset role;
insert into auth.sessions (id, user_id, created_at, updated_at)
values ('541ed7d5-afb1-40ea-a1d3-42a33064ba36', '10000000-0000-0000-0000-000000000001', now(), now());

set local role service_role;
do $$
declare
  session constant uuid := '541ed7d5-afb1-40ea-a1d3-42a33064ba36';
  actor constant uuid := '10000000-0000-0000-0000-000000000001';
  school constant uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  first_claim constant uuid := gen_random_uuid();
  second_claim constant uuid := gen_random_uuid();
begin
  if public.staff_recovery_claim_reset(session, '10000000-0000-0000-0000-000000000002', school, first_claim, false)
     or public.staff_recovery_claim_reset(session, actor, 'bbbbbbbb-0000-0000-0000-000000000002', first_claim, false)
     or not public.staff_recovery_claim_reset(session, actor, school, first_claim, false)
     or public.staff_recovery_claim_reset(session, actor, school, second_claim, false)
     or public.staff_recovery_claim_reset(session, actor, school, second_claim, true)
     or not public.staff_recovery_claim_reset(session, actor, school, first_claim, true)
     or not public.staff_recovery_claim_reset(session, actor, school, second_claim, false) then
    raise exception 'Reset claim did not enforce one active owner or safe retry';
  end if;
end $$;

rollback;
