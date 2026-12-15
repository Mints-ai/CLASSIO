-- Run after the staff offboarding migration on a disposable, seeded database.
begin;

insert into auth.users (id, email, email_confirmed_at, aud, role)
values ('10000000-0000-0000-0000-000000000015', 'offboarding-admin@example.test', now(), 'authenticated', 'authenticated');

insert into public.user_profiles (id, school_id, role, full_name, email, status)
values ('10000000-0000-0000-0000-000000000015', 'aaaaaaaa-0000-0000-0000-000000000001',
        'school_admin', 'Offboarding administrator', 'offboarding-admin@example.test', 'active');

insert into public.school_staff (id, school_id, user_id, staff_role, full_name, email)
values
  ('a1111111-0000-0000-0000-000000000015', 'aaaaaaaa-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000015', 'school_admin', 'Offboarding administrator', 'offboarding-admin@example.test'),
  ('a1111111-0000-0000-0000-000000000016', 'aaaaaaaa-0000-0000-0000-000000000001',
   null, 'teacher', 'Recipient to deactivate', 'offboarding-recipient@example.test'),
  ('a1111111-0000-0000-0000-000000000017', 'aaaaaaaa-0000-0000-0000-000000000001',
   null, 'teacher', 'Recipient of departing issuer', 'offboarding-issuer-recipient@example.test'),
  ('a1111111-0000-0000-0000-000000000018', 'aaaaaaaa-0000-0000-0000-000000000001',
   null, 'teacher', 'Unrelated recipient', 'offboarding-unrelated@example.test');

insert into public.staff_invitations
  (school_id, staff_id, staff_role, recipient_email, token_hash, status, invited_by,
   expires_at, accepted_at, accepted_by_user_id)
select school_id, id, staff_role, email, repeat('e', 64), 'accepted',
       '10000000-0000-0000-0000-000000000015', now() + interval '1 hour', now(), user_id
from public.school_staff
where id = 'a1111111-0000-0000-0000-000000000002';

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
do $$
begin
  if public.current_user_role() is distinct from 'teacher'
     or not exists (select 1 from public.academic_years)
     or not exists (select 1 from public.student_enrollments)
     or exists (select 1 from public.schools where id = 'bbbbbbbb-0000-0000-0000-000000000002') then
    raise exception 'Active teacher membership or tenant isolation failed';
  end if;
end $$;

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000015","role":"authenticated","aal":"aal1"}';
do $$
begin
  if public.current_user_role() is distinct from 'school_admin'
     or not exists (select 1 from public.schools)
     or not exists (select 1 from public.school_staff where user_id = auth.uid())
     or public.is_school_admin('aaaaaaaa-0000-0000-0000-000000000001') then
    raise exception 'AAL1 must expose MFA bootstrap metadata without admin privileges';
  end if;
end $$;

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000015","role":"authenticated","aal":"aal2"}';
select public.admin_issue_staff_invitation('aaaaaaaa-0000-0000-0000-000000000001',
  'a1111111-0000-0000-0000-000000000017', repeat('a', 64));

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
select public.admin_issue_staff_invitation('aaaaaaaa-0000-0000-0000-000000000001',
  'a1111111-0000-0000-0000-000000000016', repeat('b', 64));
select public.admin_issue_staff_invitation('aaaaaaaa-0000-0000-0000-000000000001',
  'a1111111-0000-0000-0000-000000000018', repeat('c', 64));

do $$
declare
  school constant uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
begin
  if not public.admin_set_staff_active(school, 'a1111111-0000-0000-0000-000000000002', false)
     or not public.admin_set_staff_active(school, 'a1111111-0000-0000-0000-000000000015', false)
     or not public.admin_set_staff_active(school, 'a1111111-0000-0000-0000-000000000016', false) then
    raise exception 'Staff deactivation failed';
  end if;
  perform public.admin_set_staff_active(school, 'a1111111-0000-0000-0000-000000000016', false);
  if (select count(*) from public.staff_invitations
      where token_hash in (repeat('a', 64), repeat('b', 64))
        and status = 'revoked' and revoked_at is not null and revoked_by = auth.uid()) <> 2
     or not exists (select 1 from public.staff_invitations where token_hash = repeat('c', 64) and status = 'pending') then
    raise exception 'Recipient and issuer invitations must be revoked, leaving unrelated invitations pending';
  end if;
  if not exists (
    select 1 from public.staff_invitations where token_hash = repeat('e', 64)
      and status = 'accepted' and accepted_at is not null and revoked_at is null
      and accepted_by_user_id = '10000000-0000-0000-0000-000000000002'
  ) then
    raise exception 'Offboarding modified accepted invitation history';
  end if;
end $$;

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
do $$
begin
  if public.current_user_school_id() is not null or public.current_user_role() is not null
     or exists (select 1 from public.schools)
     or exists (select 1 from public.academic_years)
     or exists (select 1 from public.school_staff)
     or exists (select 1 from public.teacher_class_assignments)
     or exists (select 1 from public.student_enrollments)
     or not exists (select 1 from public.user_profiles where id = auth.uid()) then
    raise exception 'Deactivated teacher must retain only self identity, without school membership';
  end if;
  update public.user_profiles set full_name = 'Unauthorized update' where id = auth.uid();
  if found then raise exception 'Deactivated teacher updated their profile'; end if;
end $$;

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000015","role":"authenticated","aal":"aal2"}';
do $$
begin
  if public.current_user_school_id() is not null or public.current_user_role() is not null
     or public.is_school_admin('aaaaaaaa-0000-0000-0000-000000000001')
     or exists (select 1 from public.academic_years) then
    raise exception 'AAL2 did not lose school access after deactivation';
  end if;
  begin
    perform public.admin_issue_staff_invitation('aaaaaaaa-0000-0000-0000-000000000001',
      'a1111111-0000-0000-0000-000000000018', repeat('d', 64));
    raise exception 'Deactivated administrator issued a new invitation';
  exception when insufficient_privilege then null;
  end;
end $$;

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
select public.admin_set_staff_active('aaaaaaaa-0000-0000-0000-000000000001',
  'a1111111-0000-0000-0000-000000000015', true);
select public.admin_set_staff_active('aaaaaaaa-0000-0000-0000-000000000001',
  'a1111111-0000-0000-0000-000000000016', true);
do $$
begin
  if (select count(*) from public.staff_invitations
      where token_hash in (repeat('a', 64), repeat('b', 64)) and status = 'revoked') <> 2 then
    raise exception 'Reactivation restored a revoked invitation';
  end if;
end $$;

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}';
do $$
begin
  if public.current_user_school_id() is not null or public.current_user_role() is not null
     or public.current_active_family_id() is not null then
    raise exception 'Staff-only pilot exposed family membership';
  end if;
end $$;
reset role;
update public.deployment_settings set bool_value = false where key = 'staff_only_pilot';
set local role authenticated;
do $$
begin
  if public.current_user_role() is distinct from 'family'
     or public.current_user_school_id() is distinct from 'aaaaaaaa-0000-0000-0000-000000000001'::uuid
     or public.current_active_family_id() is null
     or not exists (select 1 from public.get_my_family_children()) then
    raise exception 'Family lost previously authorized access when the pilot is off';
  end if;
  update public.user_profiles set full_name = full_name where id = auth.uid();
  if not found then raise exception 'Active family lost its own profile update'; end if;
end $$;

rollback;
