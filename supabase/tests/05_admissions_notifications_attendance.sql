-- ONLY run against an isolated development database with the synthetic seed.
-- Test transaction is rolled back; do not run on the shared personal project.
begin;
do $$ begin if to_regclass('public.deployment_settings') is not null then update public.deployment_settings set bool_value = false where key = 'staff_only_pilot'; end if; end $$;
set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
declare app uuid; eid uuid;
begin
 insert into public.admission_applications(school_id,academic_year_id,class_id,application_reference,pupil_name,guardian_name,status)
 values('aaaaaaaa-0000-0000-0000-000000000001','aa202600-0000-0000-0000-000000000002','ac202600-0000-0000-0000-000000000001','TEST-PHASE5','Synthetic pupil','Synthetic guardian','offered') returning id into app;
 eid:=public.confirm_admission('aaaaaaaa-0000-0000-0000-000000000001',app,'TEST-PHASE5','998');
 if eid is distinct from public.confirm_admission('aaaaaaaa-0000-0000-0000-000000000001',app,'TEST-PHASE5','998') then raise exception 'Idempotency failed'; end if;
 if not exists(select 1 from public.admission_applications where id=app and status='enrolled') then raise exception 'Application not enrolled'; end if;
 perform set_config('classio_test.app',app::text,true);
 perform set_config('classio_test.enrollment',eid::text,true);
end $$;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
do $$
declare eid uuid:=current_setting('classio_test.enrollment')::uuid; nid uuid;
begin
 select id into strict nid from public.enrollment_notifications where enrollment_id=eid;
 if not public.mark_enrollment_notification_read(nid) then raise exception 'Recipient read failed'; end if;
 if not public.record_pupil_attendance('aaaaaaaa-0000-0000-0000-000000000001',eid,'present') then raise exception 'Attendance write failed'; end if;
 if not exists(select 1 from public.pupil_attendance where enrollment_id=eid and status='present') then raise exception 'Attendance missing'; end if;
 if exists(select 1 from public.admission_applications where id=current_setting('classio_test.app')::uuid) then raise exception 'Teacher can read private application'; end if;
 perform set_config('classio_test.notice',nid::text,true);
end $$;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}';
do $$
declare eid uuid:=current_setting('classio_test.enrollment')::uuid;
begin
 if exists(select 1 from public.enrollment_notifications where enrollment_id=eid) then raise exception 'Other teacher can read notice'; end if;
 if public.mark_enrollment_notification_read(current_setting('classio_test.notice')::uuid) then raise exception 'Other teacher marked notice'; end if;
 begin
   perform public.record_pupil_attendance('aaaaaaaa-0000-0000-0000-000000000001',eid,'absent');
   raise exception 'Other teacher wrote attendance';
 exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims to '{"sub":"20000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
do $$ begin
 if exists(select 1 from public.pupil_attendance where enrollment_id=current_setting('classio_test.enrollment')::uuid) then raise exception 'Cross-school attendance exposed'; end if;
end $$;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';
do $$ begin
 begin
   perform public.confirm_admission('aaaaaaaa-0000-0000-0000-000000000001',current_setting('classio_test.app')::uuid,'TEST-PHASE5','998');
   raise exception 'AAL1 administrator enrolled pupil';
 exception when insufficient_privilege then null; end;
end $$;
rollback;
