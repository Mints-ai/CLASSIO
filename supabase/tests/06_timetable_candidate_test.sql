-- Isolated synthetic seeded database only. Apply migrations through 202612030002 first.
begin;
do $$ begin if to_regclass('public.deployment_settings') is not null then update public.deployment_settings set bool_value = false where key = 'staff_only_pilot'; end if; end $$;
set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
do $$
declare
 s uuid:='aaaaaaaa-0000-0000-0000-000000000001';
 y uuid:='aa202600-0000-0000-0000-000000000002';
 c uuid:='ac202600-0000-0000-0000-000000000001';
 c2 uuid:='ac202600-0000-0000-0000-000000000002';
 t uuid:='a1111111-0000-0000-0000-000000000002';
 t2 uuid:='a1111111-0000-0000-0000-000000000003';
 p uuid; stamp timestamptz;
begin
 p:=public.save_timetable_period(s,y,c,t,1::smallint,540,600,'Maths','Addition','Room 1','');
 perform set_config('classio_test.period',p::text,true);
 select updated_at into stamp from public.school_timetable_periods where id=p;
 begin
  perform public.save_timetable_period(s,y,c,t,1::smallint,550,610,'Maths','Overlap','Room 2','');
  raise exception 'Class conflict accepted';
 exception when exclusion_violation then null; end;
 begin
  perform public.save_timetable_period(s,y,c2,t2,1::smallint,550,610,'Maths','Overlap',' room 1 ','');
  raise exception 'Room conflict accepted';
 exception when exclusion_violation then null; end;
 insert into public.teacher_class_assignments(school_id,academic_year_id,class_id,staff_id) values(s,y,c2,t);
 begin
  perform public.save_timetable_period(s,y,c2,t,1::smallint,550,610,'Maths','Overlap','Room 2','');
  raise exception 'Teacher conflict accepted';
 exception when exclusion_violation then null; end;
 perform public.save_timetable_period(s,y,c,t,1::smallint,540,600,'Maths','Updated title','Room 1','',p,stamp);
 begin
  perform public.save_timetable_period(s,y,c,t,1::smallint,540,600,'Maths','Stale title','Room 1','',p,stamp);
  raise exception 'Stale edit accepted';
 exception when serialization_failure then null; end;
 perform public.save_timetable_period(s,y,c2,t2,1::smallint,600,660,'Maths','Adjacent period','Room 1','');
end $$;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}';
do $$ begin
 if exists(select 1 from public.school_timetable_periods where id=current_setting('classio_test.period')::uuid) then raise exception 'Unassigned teacher read class timetable'; end if;
 begin
  perform public.remove_timetable_period('aaaaaaaa-0000-0000-0000-000000000001',current_setting('classio_test.period')::uuid,now());
  raise exception 'Teacher removed period';
 exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal1"}';
do $$ begin
 if not exists(select 1 from public.school_timetable_periods where id=current_setting('classio_test.period')::uuid) then raise exception 'Verified family could not read child timetable'; end if;
end $$;
set local request.jwt.claims to '{"sub":"20000000-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}';
do $$ begin
 if exists(select 1 from public.school_timetable_periods where id=current_setting('classio_test.period')::uuid) then raise exception 'Cross-school family read timetable'; end if;
end $$;
rollback;
