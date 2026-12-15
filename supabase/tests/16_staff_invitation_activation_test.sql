begin;

insert into public.school_staff (id, school_id, staff_role, full_name, email)
values ('a1111111-0000-0000-0000-000000000061', 'aaaaaaaa-0000-0000-0000-000000000001',
        'teacher', 'Activation fixture', 'activation-fixture@example.test');

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';
do $$
begin
  begin
    perform public.admin_begin_staff_invitation_delivery('aaaaaaaa-0000-0000-0000-000000000001',
      'a1111111-0000-0000-0000-000000000061', gen_random_uuid(), repeat('a', 64));
    raise exception 'AAL1 could start a delivery';
  exception when insufficient_privilege then null;
  end;
  if has_function_privilege(current_user, 'public.staff_invitation_delivery_context(uuid)', 'execute')
     or has_function_privilege(current_user, 'public.finish_staff_invitation_delivery(uuid, boolean)', 'execute') then
    raise exception 'Authenticated role has access to privileged delivery operations';
  end if;
end $$;

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
declare
  school constant uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  staff constant uuid := 'a1111111-0000-0000-0000-000000000061';
  request constant uuid := 'a152f135-00e1-4a3c-b8c1-e152b92b61df';
  hash constant text := encode(extensions.digest(repeat('a', 64), 'sha256'), 'hex');
  initial jsonb;
begin
  begin
    perform public.admin_begin_staff_invitation_delivery('bbbbbbbb-0000-0000-0000-000000000002', staff, request, hash);
    raise exception 'Cross-school delivery succeeded';
  exception when insufficient_privilege then null;
  end;
  initial := public.admin_begin_staff_invitation_delivery(school, staff, request, hash);
  if initial ->> 'state' is distinct from 'claimed'
    or public.admin_begin_staff_invitation_delivery(school, staff, request, hash) ->> 'state' is distinct from 'sending'
    or public.admin_begin_staff_invitation_delivery(school, staff, gen_random_uuid(), repeat('b', 64)) ->> 'state' is distinct from 'sending' then
    raise exception 'Duplicate send obtained another active delivery claim';
  end if;
end $$;

reset role;
do $$
declare
  delivery staff_activation.deliveries%rowtype;
  replacement uuid;
begin
  select * into strict delivery from staff_activation.deliveries where staff_id = 'a1111111-0000-0000-0000-000000000061';
  if not public.finish_staff_invitation_delivery(delivery.claim, false) then raise exception 'Failure state not recorded'; end if;
  replacement := (public.admin_begin_staff_invitation_delivery('aaaaaaaa-0000-0000-0000-000000000001',
    delivery.staff_id, delivery.request_id, encode(extensions.digest(repeat('a', 64), 'sha256'), 'hex')) ->> 'claim')::uuid;
  if replacement is null or replacement = delivery.claim
    or public.finish_staff_invitation_delivery(delivery.claim, true)
    or (select attempts from staff_activation.deliveries where claim = replacement) is distinct from 2 then
    raise exception 'Retry did not preserve one invitation with a new claim';
  end if;
  insert into auth.users (id, email, raw_user_meta_data, confirmation_token, invited_at)
    values ('10000000-0000-0000-0000-000000000061', 'activation-fixture@example.test',
      jsonb_build_object('classio_staff_birth', delivery.birth_marker), repeat('c', 64), now());
  if not public.check_staff_invitation_confirmation(repeat('a', 64), repeat('c', 64), 'invite')
    or public.check_staff_invitation_confirmation(repeat('a', 64), repeat('d', 64), 'invite') then
    raise exception 'Email verification proof was not bound to the app invitation';
  end if;
  update auth.users set encrypted_password = extensions.crypt('provider-generated-fixture', extensions.gen_salt('bf'))
    where id = '10000000-0000-0000-0000-000000000061';
  update auth.users set email_confirmed_at = now() where id = '10000000-0000-0000-0000-000000000061';
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000061","role":"authenticated","aal":"aal1"}';
do $$
begin
  if public.staff_invitation_activation_state(repeat('a', 64)) is distinct from 'password_required' then
    raise exception 'New identity did not require a password';
  end if;
  begin
    perform public.redeem_staff_invitation(repeat('a', 64));
    raise exception 'Direct redemption bypassed the initial password requirement';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
update auth.users set encrypted_password = extensions.crypt('disposable-fixture-password', extensions.gen_salt('bf'))
where id = '10000000-0000-0000-0000-000000000061';
do $$
begin
  begin
    update auth.users set encrypted_password = extensions.crypt('different-fixture-password', extensions.gen_salt('bf'))
    where id = '10000000-0000-0000-0000-000000000061';
    raise exception 'A concurrent initial password update could overwrite the first';
  exception when insufficient_privilege then null;
  end;
end $$;

set local role authenticated;
do $$
begin
  if public.staff_invitation_activation_state(repeat('a', 64)) is distinct from 'ready'
     or public.redeem_staff_invitation(repeat('a', 64)) ->> 'status' is distinct from 'active' then
    raise exception 'Verified staff identity with a password could not activate';
  end if;
  if public.staff_invitation_activation_state(repeat('a', 64)) is not null then
    raise exception 'Accepted invitation can be reused';
  end if;
end $$;

rollback;
