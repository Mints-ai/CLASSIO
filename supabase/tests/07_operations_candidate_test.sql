-- Run in an isolated synthetic seeded database after phases 6 and 7 candidates.
begin;
do $$ begin if to_regclass('public.deployment_settings') is not null then update public.deployment_settings set bool_value = false where key = 'staff_only_pilot'; end if; end $$;
set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
declare s uuid:='aaaaaaaa-0000-0000-0000-000000000001'; eid uuid; charge uuid; route uuid; payment uuid; req uuid:=gen_random_uuid(); stamp timestamptz;
begin
 select id into strict eid from public.student_enrollments where school_id=s and student_id='51111111-0000-0000-0000-000000000001' and status='active';
 perform set_config('classio_test.enrollment',eid::text,true);
 charge:=public.create_fee_charge(s,eid,'Synthetic tuition',current_date,100000);
 payment:=public.record_fee_payment(s,charge,25000,current_date,'cash','synthetic receipt',req);
 if payment is distinct from public.record_fee_payment(s,charge,25000,current_date,'cash','synthetic receipt',req) then raise exception 'Idempotency failed';end if;
 if (select count(*) from public.fee_payments where charge_id=charge)<>1 then raise exception 'Duplicate payment';end if;
 begin
  perform public.record_fee_payment(s,charge,80000,current_date,'cash','',gen_random_uuid());raise exception 'Overpayment accepted';
 exception when invalid_parameter_value then null;end;
 route:=public.save_transport_route(s,'Synthetic Route','BUS','Test driver','+910000000000','scheduled','');
 select updated_at into stamp from public.transport_routes where id=route;
 perform public.save_transport_route(s,'Synthetic Route','BUS','Test driver','+910000000001','in_transit','',route,stamp);
 perform public.assign_transport(s,eid,route,'Test stop','08:00'::time,'14:00'::time);
 perform public.save_assessment_result(s,eid,'Maths','Test checkpoint',current_date,75,100);
 begin
 perform public.save_assessment_result(s,eid,'Maths','Bad checkpoint',current_date,101,100);raise exception 'Invalid score accepted';
 exception when check_violation then null;end;
 perform set_config('classio_test.charge',charge::text,true);
 perform set_config('classio_test.route',route::text,true);
end $$;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
do $$ declare s uuid:='aaaaaaaa-0000-0000-0000-000000000001';eid uuid:=current_setting('classio_test.enrollment')::uuid;
begin
 if exists(select 1 from public.fee_charges) then raise exception 'Teacher can see fees';end if;
 if not exists(select 1 from public.transport_routes where id=current_setting('classio_test.route')::uuid) then raise exception 'Teacher cannot see assigned transport';end if;
 if not public.record_transport_boarding(s,eid,'boarded') then raise exception 'Boarding write failed';end if;
 perform public.save_assessment_result(s,eid,'Maths','Test checkpoint',current_date,80,100);
 perform public.record_pupil_attendance(s,eid,'present');
 begin
 perform public.create_fee_charge(s,eid,'Unauthorized',current_date,20);raise exception 'Teacher fee write accepted';
 exception when insufficient_privilege then null;end;
end $$;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}';
do $$ declare eid uuid:=current_setting('classio_test.enrollment')::uuid;
begin
 if exists(select 1 from public.transport_assignments where enrollment_id=eid) or exists(select 1 from public.assessment_results where enrollment_id=eid) then raise exception 'Cross-class leak';end if;
 begin
 perform public.record_transport_boarding('aaaaaaaa-0000-0000-0000-000000000001',eid,'absent');raise exception 'Cross-class boarding accepted';
 exception when insufficient_privilege then null;end;
end $$;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}';
do $$ declare eid uuid:=current_setting('classio_test.enrollment')::uuid;
begin
 if not exists(select 1 from public.get_my_family_children() where enrollment_id=eid) then raise exception 'Family child missing';end if;
 if not exists(select 1 from public.get_my_child_attendance(eid) where status='present') then raise exception 'Attendance missing';end if;
 if not exists(select 1 from public.get_my_child_fees(eid) where amount_paise=100000 and paid_paise=25000) then raise exception 'Fee balance incorrect';end if;
 if not exists(select 1 from public.get_my_child_transport(eid) where driver_phone='+910000000001' and boarding_status='boarded') then raise exception 'Updated driver contact or boarding missing';end if;
 if not exists(select 1 from public.get_my_child_progress(eid) where score=80) then raise exception 'Updated marks missing';end if;
 if exists(select 1 from public.fee_charges) or exists(select 1 from public.transport_routes) then raise exception 'Family bypassed restricted projection';end if;
end $$;
set local request.jwt.claims to '{"sub":"20000000-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}';
do $$ declare eid uuid:=current_setting('classio_test.enrollment')::uuid;begin
 if exists(select 1 from public.get_my_child_fees(eid)) or exists(select 1 from public.get_my_child_transport(eid)) or exists(select 1 from public.get_my_child_progress(eid)) or exists(select 1 from public.get_my_child_attendance(eid)) then raise exception 'Cross-school family projection leak';end if;
end $$;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';
do $$ begin
 begin
 perform public.record_fee_payment('aaaaaaaa-0000-0000-0000-000000000001',current_setting('classio_test.charge')::uuid,100,current_date,'cash','',gen_random_uuid());raise exception 'AAL1 payment accepted';
 exception when insufficient_privilege then null;end;
end $$;
rollback;
