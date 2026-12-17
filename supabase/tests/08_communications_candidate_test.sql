-- Isolated synthetic database only; never run on shared classio-dev.
begin;
do $$ begin if to_regclass('public.deployment_settings') is not null then update public.deployment_settings set bool_value = false where key = 'staff_only_pilot'; end if; end $$;
set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}';
do $$
declare s uuid:='aaaaaaaa-0000-0000-0000-000000000001'; e uuid; t uuid:='a1111111-0000-0000-0000-000000000002'; f uuid; thread uuid; m uuid; req uuid:=gen_random_uuid();
begin
 select enrollment_id into strict e from public.get_my_family_children() where student_id='51111111-0000-0000-0000-000000000001';
 f:=public.current_active_family_id();
 if not exists(select 1 from public.get_family_message_contacts(e) where teacher_id=t) then raise exception 'Assigned teacher missing';end if;
 if exists(select 1 from public.get_family_message_contacts(e) where teacher_id<>t) then raise exception 'Unassigned contact visible';end if;
 begin
   perform public.open_family_teacher_thread(s,e,f,'a1111111-0000-0000-0000-000000000003');
   raise exception 'Family opened unassigned thread';
 exception when insufficient_privilege then null; end;
 thread:=public.open_family_teacher_thread(s,e,f,t);
 m:=public.send_family_teacher_message(s,thread,'Synthetic parent message',req);
 if public.acknowledge_family_messages(s,thread,array[m])<>0 then raise exception 'Sender acknowledged own message'; end if;
 perform set_config('classio_test.message',m::text,true);
 if m is distinct from public.send_family_teacher_message(s,thread,'Synthetic parent message',req) then raise exception 'Message retry duplicated';end if;
 if (select count(*) from public.family_teacher_messages where thread_id=thread)<>1 then raise exception 'Message duplication';end if;
 perform set_config('classio_test.thread',thread::text,true);perform set_config('classio_test.enrollment',e::text,true);
end $$;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
do $$ declare s uuid:='aaaaaaaa-0000-0000-0000-000000000001';thread uuid:=current_setting('classio_test.thread')::uuid;
begin
 if not exists(select 1 from public.list_my_conversations() where id=thread) then raise exception 'Recipient teacher cannot read conversation';end if;
 if public.acknowledge_family_messages(s,thread,array[current_setting('classio_test.message')::uuid])<>1 then raise exception 'Missing receipt';end if;
 if public.acknowledge_family_messages(s,thread,array[current_setting('classio_test.message')::uuid])<>0 then raise exception 'Duplicate receipt';end if;
 perform set_config('classio_test.reply',public.send_family_teacher_message(s,thread,'Synthetic reply',gen_random_uuid())::text,true);
end $$;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}';
do $$ begin
 if exists(select 1 from public.family_teacher_messages where thread_id=current_setting('classio_test.thread')::uuid) then raise exception 'Unrelated teacher reads private message';end if;
end $$;
reset role;
savepoint before_reassignment;
delete from public.teacher_class_assignments where staff_id='a1111111-0000-0000-0000-000000000002';
set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
do $$ begin
 if exists(select 1 from public.list_my_conversations() where id=current_setting('classio_test.thread')::uuid) then raise exception 'Reassigned teacher retained thread'; end if;
 begin
   perform public.acknowledge_family_messages('aaaaaaaa-0000-0000-0000-000000000001',current_setting('classio_test.thread')::uuid,array[current_setting('classio_test.message')::uuid]);
   raise exception 'Reassigned teacher acknowledged messages';
 exception when insufficient_privilege then null; end;
end $$;
rollback to before_reassignment;
set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
do $$
declare s uuid:='aaaaaaaa-0000-0000-0000-000000000001'; y uuid:='aa202600-0000-0000-0000-000000000002'; c uuid:='ac202600-0000-0000-0000-000000000001'; p uuid;stamp timestamptz;
begin
 p:=public.save_learning_post(s,y,c,'homework','Synthetic homework','Read the chapter',current_date,'');
 select updated_at into stamp from public.school_learning_posts where id=p;
 perform public.transition_learning_post(s,p,'pending_approval','',stamp);
 select updated_at into stamp from public.school_learning_posts where id=p;
 begin
 perform public.transition_learning_post(s,p,'approved','',stamp);raise exception 'Teacher self-approved';
 exception when invalid_parameter_value then null;end;
 perform set_config('classio_test.post',p::text,true);
end $$;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}';
do $$ declare p uuid:=current_setting('classio_test.post')::uuid; e uuid:=current_setting('classio_test.enrollment')::uuid;
begin
 if exists(select 1 from public.get_my_child_learning_posts(e) where id=p) then raise exception 'Unapproved homework leaked';end if;
 begin
 perform public.set_family_learning_response(p,e,'done');raise exception 'Unapproved response accepted';
 exception when insufficient_privilege then null;end;
end $$;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$ declare s uuid:='aaaaaaaa-0000-0000-0000-000000000001';p uuid:=current_setting('classio_test.post')::uuid;stamp timestamptz; inv uuid;
begin
 if exists(select 1 from public.family_teacher_messages where thread_id=current_setting('classio_test.thread')::uuid) then raise exception 'Admin reads private correspondence';end if;
 select updated_at into stamp from public.school_learning_posts where id=p;
 perform public.transition_learning_post(s,p,'approved','',stamp);
 inv:=public.issue_family_invitation(s,current_setting('classio_test.enrollment')::uuid,'Synthetic invite','sharma.family@example.com',encode(digest(convert_to(repeat('b',64),'utf8'),'sha256'),'hex'));
 if not exists(select 1 from public.family_invitations where id=inv and token_hash=encode(digest(convert_to(repeat('b',64),'utf8'),'sha256'),'hex') and status='pending') then raise exception 'Invitation missing';end if;
end $$;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}';
do $$ declare p uuid:=current_setting('classio_test.post')::uuid;e uuid:=current_setting('classio_test.enrollment')::uuid;
begin
 if not exists(select 1 from public.get_my_child_learning_posts(e) where id=p) then raise exception 'Approved homework missing';end if;
 if not exists(select 1 from public.family_teacher_messages where id=current_setting('classio_test.message')::uuid and delivered_at is not null) then raise exception 'Sender cannot see receipt';end if;
 if public.acknowledge_family_messages('aaaaaaaa-0000-0000-0000-000000000001',current_setting('classio_test.thread')::uuid,array[current_setting('classio_test.reply')::uuid])<>1 then raise exception 'Family receipt missing';end if;
 if exists(select 1 from public.school_learning_posts where id=p) then raise exception 'Family exposed private author metadata';end if;
 perform public.set_family_learning_response(p,e,'done');
 if not exists(select 1 from public.get_my_child_learning_posts(e) where id=p and response='done') then raise exception 'Response missing';end if;
end $$;
set local request.jwt.claims to '{"sub":"20000000-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}';
do $$ declare p uuid:=current_setting('classio_test.post')::uuid;e uuid:=current_setting('classio_test.enrollment')::uuid;
begin
 if exists(select 1 from public.get_my_child_learning_posts(e)) or exists(select 1 from public.family_teacher_messages where thread_id=current_setting('classio_test.thread')::uuid) then raise exception 'Cross-school disclosure';end if;
 begin
 perform public.set_family_learning_response(p,e,'done');raise exception 'Cross-school write';
 exception when insufficient_privilege then null;end;
end $$;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$ begin
 perform public.admin_revoke_family_student_link((select id from public.family_student_links where family_id='f1111111-0000-0000-0000-000000000001' and student_id='51111111-0000-0000-0000-000000000001' and status='verified'),'Synthetic revocation');
end $$;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}';
do $$ begin
 if exists(select 1 from public.family_teacher_messages where thread_id=current_setting('classio_test.thread')::uuid) or exists(select 1 from public.get_my_child_learning_posts(current_setting('classio_test.enrollment')::uuid)) then raise exception 'Revoked family access persisted';end if;
end $$;
-- Anonymous proof returns only true/false for the exact high-entropy token and recipient.
reset role;
set local role anon;
do $$ begin
 if not public.check_family_invitation('sharma.family@example.com',repeat('b',64)) then raise exception 'Valid invitation rejected';end if;
 if public.check_family_invitation('wrong@example.invalid',repeat('b',64)) or public.check_family_invitation('sharma.family@example.com',repeat('c',64)) then raise exception 'Invalid invitation accepted';end if;
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000005","role":"authenticated","aal":"aal1"}';
do $$ declare r jsonb;begin
 r:=public.redeem_family_invitation(repeat('b',64));
 if r->>'status'<>'active' or not exists(select 1 from public.get_my_family_children() where enrollment_id=current_setting('classio_test.enrollment')::uuid) then raise exception 'New invitation redemption failed';end if;
 if public.check_family_invitation('sharma.family@example.com',repeat('b',64)) then raise exception 'Redeemed token remained valid';end if;
end $$;
rollback;
