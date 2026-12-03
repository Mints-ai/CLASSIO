-- Candidate migration, isolated testing first. Depends on phase 6.
begin;
create function public.can_staff_operate_enrollment(p_school uuid,p_enrollment uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.student_enrollments e
 join public.academic_years y on y.school_id=e.school_id and y.id=e.academic_year_id
 join public.students s on s.school_id=e.school_id and s.id=e.student_id
 where e.school_id=p_school and e.id=p_enrollment and y.is_current and s.status='active'
 and e.status='active' and e.enrolled_at<=(now() at time zone 'Asia/Kolkata')::date
 and (e.ended_at is null or e.ended_at>=(now() at time zone 'Asia/Kolkata')::date)
 and (public.is_school_admin(e.school_id) or public.is_assigned_teacher(e.school_id,e.class_id)));
$$;
revoke all on function public.can_staff_operate_enrollment(uuid,uuid) from public,anon;
grant execute on function public.can_staff_operate_enrollment(uuid,uuid) to authenticated;

create table public.fee_charges(
 id uuid primary key default gen_random_uuid(), school_id uuid not null, enrollment_id uuid not null,
 label text not null check(length(btrim(label)) between 1 and 150), due_date date not null,
 amount_paise integer not null check(amount_paise between 1 and 1000000000),
 created_at timestamptz not null default now(), payment_version integer not null default 0, unique(school_id,id),
 foreign key(school_id,enrollment_id) references public.student_enrollments(school_id,id) on delete restrict
);
create table public.fee_payments(
 id uuid primary key default gen_random_uuid(), school_id uuid not null, charge_id uuid not null,
 request_id uuid not null, amount_paise integer not null check(amount_paise between 1 and 1000000000),
 paid_on date not null, method text not null check(method in ('cash','bank_transfer','upi','card','other')),
 reference text not null default '' check(length(reference)<=120),
 recorded_by uuid not null, created_at timestamptz not null default now(),
 unique(school_id,request_id), foreign key(school_id,charge_id) references public.fee_charges(school_id,id) on delete restrict,
 foreign key(school_id,recorded_by) references public.user_profiles(school_id,id) on delete restrict
);
alter table public.fee_charges enable row level security;
alter table public.fee_payments enable row level security;
revoke all on public.fee_charges,public.fee_payments from public,anon,authenticated;
grant select on public.fee_charges,public.fee_payments to authenticated;
create policy fee_charge_admin_read on public.fee_charges for select to authenticated using(public.is_school_admin(school_id));
create policy fee_payment_admin_read on public.fee_payments for select to authenticated using(public.is_school_admin(school_id));
create function public.create_fee_charge(p_school_id uuid,p_enrollment_id uuid,p_label text,p_due_date date,p_amount_paise integer)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare result uuid;
begin
 if not public.is_school_admin(p_school_id) or not public.can_staff_operate_enrollment(p_school_id,p_enrollment_id) then raise exception 'Access denied' using errcode='42501'; end if;
 insert into public.fee_charges(school_id,enrollment_id,label,due_date,amount_paise)
 values(p_school_id,p_enrollment_id,btrim(p_label),p_due_date,p_amount_paise) returning id into result;
 return result;
end; $$;
create function public.record_fee_payment(p_school_id uuid,p_charge_id uuid,p_amount_paise integer,p_paid_on date,p_method text,p_reference text,p_request_id uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare c public.fee_charges%rowtype; old public.fee_payments%rowtype; result uuid; paid bigint;
begin
 if not public.is_school_admin(p_school_id) then raise exception 'Access denied' using errcode='42501'; end if;
 select * into c from public.fee_charges where school_id=p_school_id and id=p_charge_id for update;
 if not found then raise exception 'Charge not found' using errcode='22023'; end if;
 select * into old from public.fee_payments where school_id=p_school_id and request_id=p_request_id;
 if found then
  if old.charge_id=p_charge_id and old.amount_paise=p_amount_paise and old.paid_on=p_paid_on and old.method=p_method and old.reference=btrim(coalesce(p_reference,'')) then return old.id;end if;
  raise exception 'Request identifier already used' using errcode='22023';
 end if;
 select coalesce(sum(amount_paise),0) into paid from public.fee_payments where school_id=p_school_id and charge_id=p_charge_id;
 if p_amount_paise is null or p_amount_paise<=0 or paid+p_amount_paise>c.amount_paise or p_paid_on>(now() at time zone 'Asia/Kolkata')::date then raise exception 'Invalid payment or exceeds outstanding balance' using errcode='22023'; end if;
 insert into public.fee_payments(school_id,charge_id,amount_paise,paid_on,method,reference,request_id,recorded_by)
 values(p_school_id,p_charge_id,p_amount_paise,p_paid_on,p_method,btrim(coalesce(p_reference,'')),p_request_id,auth.uid()) returning id into result;
 update public.fee_charges set payment_version=payment_version+1 where school_id=p_school_id and id=p_charge_id;
 return result;
end; $$;
revoke all on function public.create_fee_charge(uuid,uuid,text,date,integer),public.record_fee_payment(uuid,uuid,integer,date,text,text,uuid) from public,anon;
grant execute on function public.create_fee_charge(uuid,uuid,text,date,integer),public.record_fee_payment(uuid,uuid,integer,date,text,text,uuid) to authenticated;
create function public.get_my_child_fees(p_enrollment_id uuid)
returns table(id uuid,label text,due_date date,amount_paise integer,paid_paise bigint)
language sql stable security definer set search_path=public,pg_temp as $$
 select f.id,f.label,f.due_date,f.amount_paise,coalesce(sum(p.amount_paise),0)
 from public.fee_charges f join public.get_my_family_children() c on c.school_id=f.school_id and c.enrollment_id=f.enrollment_id
 left join public.fee_payments p on p.school_id=f.school_id and p.charge_id=f.id
 where f.enrollment_id=p_enrollment_id group by f.id order by f.due_date,f.id;
$$;
revoke all on function public.get_my_child_fees(uuid) from public,anon;
grant execute on function public.get_my_child_fees(uuid) to authenticated;

create table public.transport_routes(
 id uuid primary key default gen_random_uuid(),school_id uuid not null references public.schools(id) on delete restrict,
 name text not null check(length(btrim(name)) between 1 and 100),vehicle text not null default '' check(length(vehicle)<=100),
 driver_name text not null default '' check(length(driver_name)<=120),driver_phone text not null default '' check(length(driver_phone)<=40),
 trip_status text not null default 'scheduled' check(trip_status in ('scheduled','in_transit','delayed','completed','cancelled')),
 notice text not null default '' check(length(notice)<=500),
 updated_at timestamptz not null default now(),unique(school_id,id),unique(school_id,name)
);
create table public.transport_assignments(
 school_id uuid not null,enrollment_id uuid not null,route_id uuid not null,stop_name text not null check(length(btrim(stop_name)) between 1 and 150),
 pickup_time time,dropoff_time time,primary key(school_id,enrollment_id),
 foreign key(school_id,enrollment_id) references public.student_enrollments(school_id,id) on delete restrict,
 foreign key(school_id,route_id) references public.transport_routes(school_id,id) on delete restrict
);
create table public.transport_boarding(
 school_id uuid not null,enrollment_id uuid not null,trip_date date not null,
 status text not null check(status in ('not_marked','boarded','dropped_off','absent')),
 recorded_by uuid not null,updated_at timestamptz not null default now(),primary key(school_id,enrollment_id,trip_date),
 foreign key(school_id,enrollment_id) references public.transport_assignments(school_id,enrollment_id) on delete restrict,
 foreign key(school_id,recorded_by) references public.user_profiles(school_id,id) on delete restrict
);
alter table public.transport_routes enable row level security;
alter table public.transport_assignments enable row level security;
alter table public.transport_boarding enable row level security;
revoke all on public.transport_routes,public.transport_assignments,public.transport_boarding from public,anon,authenticated;
grant select on public.transport_routes,public.transport_assignments,public.transport_boarding to authenticated;
create policy route_staff_read on public.transport_routes for select to authenticated using(public.is_school_admin(school_id) or exists(select 1 from public.transport_assignments a where a.school_id=transport_routes.school_id and a.route_id=transport_routes.id and public.can_staff_operate_enrollment(a.school_id,a.enrollment_id)));
create policy transport_assignment_staff_read on public.transport_assignments for select to authenticated using(public.is_school_admin(school_id) or public.can_staff_operate_enrollment(school_id,enrollment_id));
create policy boarding_staff_read on public.transport_boarding for select to authenticated using(public.is_school_admin(school_id) or (trip_date=(now() at time zone 'Asia/Kolkata')::date and public.can_staff_operate_enrollment(school_id,enrollment_id)));
create function public.save_transport_route(p_school_id uuid,p_name text,p_vehicle text,p_driver_name text,p_driver_phone text,p_trip_status text,p_notice text,p_id uuid default null,p_expected_updated_at timestamptz default null)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare result uuid;
begin
 if not public.is_school_admin(p_school_id) then raise exception 'Access denied' using errcode='42501'; end if;
 if p_id is null then
 insert into public.transport_routes(school_id,name,vehicle,driver_name,driver_phone,trip_status,notice)
 values(p_school_id,btrim(p_name),btrim(p_vehicle),btrim(p_driver_name),btrim(p_driver_phone),p_trip_status,btrim(p_notice)) returning id into result;
 else update public.transport_routes set name=btrim(p_name),vehicle=btrim(p_vehicle),driver_name=btrim(p_driver_name),driver_phone=btrim(p_driver_phone),trip_status=p_trip_status,notice=btrim(p_notice),updated_at=clock_timestamp()
 where school_id=p_school_id and id=p_id and updated_at=p_expected_updated_at returning id into result;
 if not found then raise exception 'Route changed or not found' using errcode='40001';end if;
 end if;
 return result;
end; $$;
create function public.assign_transport(p_school_id uuid,p_enrollment_id uuid,p_route_id uuid,p_stop_name text,p_pickup_time time,p_dropoff_time time)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not public.is_school_admin(p_school_id) or not public.can_staff_operate_enrollment(p_school_id,p_enrollment_id) then raise exception 'Access denied' using errcode='42501';end if;
 insert into public.transport_assignments(school_id,enrollment_id,route_id,stop_name,pickup_time,dropoff_time) values(p_school_id,p_enrollment_id,p_route_id,btrim(p_stop_name),p_pickup_time,p_dropoff_time)
 on conflict(school_id,enrollment_id) do update set route_id=excluded.route_id,stop_name=excluded.stop_name,pickup_time=excluded.pickup_time,dropoff_time=excluded.dropoff_time;
 return true;
end; $$;
create function public.record_transport_boarding(p_school_id uuid,p_enrollment_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not public.can_staff_operate_enrollment(p_school_id,p_enrollment_id) then raise exception 'Access denied' using errcode='42501';end if;
 insert into public.transport_boarding(school_id,enrollment_id,trip_date,status,recorded_by) values(p_school_id,p_enrollment_id,(now() at time zone 'Asia/Kolkata')::date,p_status,auth.uid())
 on conflict(school_id,enrollment_id,trip_date) do update set status=excluded.status,recorded_by=excluded.recorded_by,updated_at=clock_timestamp();
 return true;
end; $$;
revoke all on function public.save_transport_route(uuid,text,text,text,text,text,text,uuid,timestamptz),public.assign_transport(uuid,uuid,uuid,text,time,time),public.record_transport_boarding(uuid,uuid,text) from public,anon;
grant execute on function public.save_transport_route(uuid,text,text,text,text,text,text,uuid,timestamptz),public.assign_transport(uuid,uuid,uuid,text,time,time),public.record_transport_boarding(uuid,uuid,text) to authenticated;
create function public.get_my_child_transport(p_enrollment_id uuid)
returns table(route_name text,vehicle text,driver_name text,driver_phone text,stop_name text,pickup_time time,dropoff_time time,trip_status text,notice text,boarding_status text)
language sql stable security definer set search_path=public,pg_temp as $$
 select r.name,r.vehicle,r.driver_name,r.driver_phone,a.stop_name,a.pickup_time,a.dropoff_time,case when (r.updated_at at time zone 'Asia/Kolkata')::date=(now() at time zone 'Asia/Kolkata')::date then r.trip_status else 'scheduled' end,r.notice,coalesce(b.status,'not_marked')
 from public.transport_assignments a join public.get_my_family_children() c on c.school_id=a.school_id and c.enrollment_id=a.enrollment_id
 join public.transport_routes r on r.school_id=a.school_id and r.id=a.route_id
 left join public.transport_boarding b on b.school_id=a.school_id and b.enrollment_id=a.enrollment_id and b.trip_date=(now() at time zone 'Asia/Kolkata')::date
 where a.enrollment_id=p_enrollment_id;
$$;
revoke all on function public.get_my_child_transport(uuid) from public,anon;
grant execute on function public.get_my_child_transport(uuid) to authenticated;

create table public.assessment_results(
 id uuid primary key default gen_random_uuid(),school_id uuid not null,enrollment_id uuid not null,
 subject text not null check(length(btrim(subject)) between 1 and 100),assessment text not null check(length(btrim(assessment)) between 1 and 150),
 assessment_date date not null,score numeric(8,2) not null,max_score numeric(8,2) not null,
 check(max_score>0 and max_score<=1000000 and score>=0 and score<=max_score),recorded_by uuid not null,updated_at timestamptz not null default now(),
 unique(school_id,enrollment_id,subject,assessment,assessment_date),
 foreign key(school_id,enrollment_id) references public.student_enrollments(school_id,id) on delete restrict,
 foreign key(school_id,recorded_by) references public.user_profiles(school_id,id) on delete restrict
);
alter table public.assessment_results enable row level security;
revoke all on public.assessment_results from public,anon,authenticated;
grant select on public.assessment_results to authenticated;
create policy assessment_staff_read on public.assessment_results for select to authenticated using(public.is_school_admin(school_id) or public.can_staff_operate_enrollment(school_id,enrollment_id));
create function public.save_assessment_result(p_school_id uuid,p_enrollment_id uuid,p_subject text,p_assessment text,p_date date,p_score numeric,p_max_score numeric)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare result uuid;
begin
 if not public.can_staff_operate_enrollment(p_school_id,p_enrollment_id) then raise exception 'Access denied' using errcode='42501';end if;
 insert into public.assessment_results(school_id,enrollment_id,subject,assessment,assessment_date,score,max_score,recorded_by)
 values(p_school_id,p_enrollment_id,btrim(p_subject),btrim(p_assessment),p_date,p_score,p_max_score,auth.uid())
 on conflict(school_id,enrollment_id,subject,assessment,assessment_date) do update set score=excluded.score,max_score=excluded.max_score,recorded_by=excluded.recorded_by,updated_at=clock_timestamp() returning id into result;
 return result;
end; $$;
revoke all on function public.save_assessment_result(uuid,uuid,text,text,date,numeric,numeric) from public,anon;
grant execute on function public.save_assessment_result(uuid,uuid,text,text,date,numeric,numeric) to authenticated;
create function public.get_my_child_progress(p_enrollment_id uuid)
returns table(id uuid,subject text,assessment text,assessment_date date,score numeric,max_score numeric)
language sql stable security definer set search_path=public,pg_temp as $$
 select a.id,a.subject,a.assessment,a.assessment_date,a.score,a.max_score from public.assessment_results a
 join public.get_my_family_children() c on c.school_id=a.school_id and c.enrollment_id=a.enrollment_id
 where a.enrollment_id=p_enrollment_id order by a.assessment_date desc,a.id limit 500;
$$;
revoke all on function public.get_my_child_progress(uuid) from public,anon;
grant execute on function public.get_my_child_progress(uuid) to authenticated;
commit;
