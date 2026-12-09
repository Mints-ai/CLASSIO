-- Isolated storage-policy fixture only, not a managed Storage API test.
begin;
do $$ begin if to_regclass('public.deployment_settings') is not null then update public.deployment_settings set bool_value = false where key = 'staff_only_pilot'; end if; end $$;
set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
do $$
declare s uuid:='aaaaaaaa-0000-0000-0000-000000000001';y uuid:='aa202600-0000-0000-0000-000000000002';c uuid:='ac202600-0000-0000-0000-000000000001';p uuid;a record;stamp timestamptz;
begin
 p:=public.save_learning_post(s,y,c,'material','Private lesson','',null,'');
 select * into strict a from public.register_learning_attachment(s,p,'lesson.pdf','application/pdf',100);
 perform set_config('classio_test.post',p::text,true);perform set_config('classio_test.attachment',a.id::text,true);perform set_config('classio_test.path',a.object_path,true);
 if not public.can_upload_learning_object(a.object_path) then raise exception 'Registered upload denied';end if;
 if public.can_upload_learning_object(a.object_path||'-unregistered') then raise exception 'Arbitrary path authorized';end if;
 begin
 perform public.finalize_learning_attachment(a.id);raise exception 'Finalized missing object';
 exception when invalid_parameter_value then null;end;
 select updated_at into stamp from public.school_learning_posts where id=p;
 begin
 perform public.transition_learning_post(s,p,'pending_approval','',stamp);raise exception 'Submitted pending attachment';
 exception when invalid_parameter_value then null;end;
 -- Storage API substitute for policy test; no file bytes.
 insert into storage.objects(bucket_id,name) values('classio-learning',a.object_path);
 perform public.finalize_learning_attachment(a.id);
 perform public.transition_learning_post(s,p,'pending_approval','',stamp);
end $$;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}';
do $$ begin
 if exists(select 1 from storage.objects where name=current_setting('classio_test.path')) then raise exception 'Parent saw unapproved file';end if;
end $$;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$ declare p uuid:=current_setting('classio_test.post')::uuid;stamp timestamptz;begin
 select updated_at into stamp from public.school_learning_posts where id=p;
 perform public.transition_learning_post('aaaaaaaa-0000-0000-0000-000000000001',p,'approved','',stamp);
end $$;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}';
do $$ begin
 if not exists(select 1 from storage.objects where name=current_setting('classio_test.path')) then raise exception 'Verified family denied approved attachment';end if;
 if public.can_upload_learning_object(current_setting('classio_test.path')) or public.can_remove_learning_object(current_setting('classio_test.path')) then raise exception 'Parent can alter attachment';end if;
end $$;
set local request.jwt.claims to '{"sub":"20000000-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}';
do $$ begin
 if exists(select 1 from storage.objects where name=current_setting('classio_test.path')) then raise exception 'Cross-school attachment leaked';end if;
end $$;
rollback;
