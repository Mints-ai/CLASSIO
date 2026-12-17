-- Synthetic seed only. All state changes roll back.
begin;
update public.deployment_settings set bool_value = false where key = 'staff_only_pilot';
set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}';
select set_config('classio_test.pupil', (
  select enrollment_id::text from public.get_my_family_children()
  where student_id = '51111111-0000-0000-0000-000000000001'
), true);
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';
do $$
declare
  school uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  pupil uuid := current_setting('classio_test.pupil')::uuid;
  email text := 'sharma.family@example.com';
  invitation uuid;
  link uuid;
begin
  begin
    perform public.issue_family_invitation(school,pupil,'Test',email,repeat('0',64));
    raise exception 'AAL1 issued invitation';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims','{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}',true);
  invitation := public.issue_family_invitation(school,pupil,'Test',email,encode(digest(repeat('a',64),'sha256'),'hex'));
  select link_id into strict link from public.list_school_family_links(school) where invitation_id=invitation;
  invitation := public.reissue_family_invitation(school,link,encode(digest(repeat('b',64),'sha256'),'hex'),email);
  if public.check_family_invitation(email,repeat('a',64)) or not public.check_family_invitation(email,repeat('b',64)) then
    raise exception 'Code replacement failed';
  end if;
  perform public.admin_revoke_family_invitation(invitation);
  if public.check_family_invitation(email,repeat('b',64)) then raise exception 'Revoked code usable'; end if;
  invitation := public.reissue_family_invitation(school,link,encode(digest(repeat('c',64),'sha256'),'hex'),email);
  perform set_config('classio_test.invite',invitation::text,true);
end $$;
reset role;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000005","role":"authenticated","aal":"aal1"}';
savepoint unconfirmed;
update auth.users set email_confirmed_at=null where id=auth.uid();
set local role authenticated;
do $$ begin
  perform public.redeem_family_invitation(repeat('c',64));
  raise exception 'Unconfirmed account activated';
exception when insufficient_privilege then null;
end $$;
rollback to unconfirmed;
savepoint expired;
update public.family_invitations set created_at=now()-interval '3 days', expires_at=now()-interval '1 day'
where id=current_setting('classio_test.invite')::uuid;
set local role authenticated;
do $$ begin
  if public.check_family_invitation('sharma.family@example.com',repeat('c',64)) then raise exception 'Expired code usable'; end if;
  perform public.redeem_family_invitation(repeat('c',64));
  raise exception 'Expired invitation activated';
exception when sqlstate 'P0004' then null;
end $$;
rollback to expired;
set local role authenticated;
do $$ begin
  perform public.redeem_family_invitation(repeat('c',64));
  if not exists (select 1 from public.get_my_family_children() where enrollment_id=current_setting('classio_test.pupil')::uuid)
    then raise exception 'Missing verified child'; end if;
  begin
    perform public.redeem_family_invitation(repeat('c',64));
    raise exception 'Invitation replayed';
  exception when unique_violation then null;
  end;
end $$;
rollback;
