-- Candidate: live communication, invitation and learning workflows.
-- Apply only after isolated testing, shared database review and approval.
begin;

-- A family invitation is a single atomic operation. Only the hash is stored.
create function public.issue_family_invitation(p_school_id uuid,p_enrollment_id uuid,p_family_name text,p_email text,p_token_hash text)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare f uuid; l uuid; i uuid; pupil uuid;
begin
 if not public.is_school_admin(p_school_id) or not public.can_staff_operate_enrollment(p_school_id,p_enrollment_id) then raise exception 'Access denied' using errcode='42501';end if;
 if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' or length(btrim(p_family_name)) not between 1 and 150 or length(btrim(p_email)) not between 5 and 254 or btrim(p_email) !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
  raise exception 'Invalid invitation details' using errcode='22023';end if;
 select student_id into strict pupil from public.student_enrollments where school_id=p_school_id and id=p_enrollment_id;
 insert into public.families(school_id,family_code,family_name,created_by)
 values(p_school_id,'FAM-'||gen_random_uuid()::text,btrim(p_family_name),auth.uid()) returning id into f;
 insert into public.family_student_links(school_id,family_id,student_id) values(p_school_id,f,pupil) returning id into l;
 insert into public.family_invitations(school_id,family_id,family_student_link_id,recipient_channel,recipient_email,token_hash,expires_at,invited_by)
 values(p_school_id,f,l,'email',lower(btrim(p_email)),p_token_hash,now()+interval '48 hours',auth.uid()) returning id into i;
 return i;
end; $$;
revoke all on function public.issue_family_invitation(uuid,uuid,text,text,text) from public,anon;
grant execute on function public.issue_family_invitation(uuid,uuid,text,text,text) to authenticated;

create function public.list_school_family_links(p_school_id uuid)
returns table(family_id uuid,family_name text,family_status text,link_id uuid,student_id uuid,pupil_name text,link_status text,invitation_id uuid,invitation_status text,expires_at timestamptz)
language sql stable security definer set search_path=public,pg_temp as $$
 select f.id,f.family_name,f.status,l.id,s.id,s.full_name,l.status,i.id,i.status,i.expires_at
 from public.families f join public.family_student_links l on l.school_id=f.school_id and l.family_id=f.id
 join public.students s on s.school_id=l.school_id and s.id=l.student_id
 left join lateral(select j.id,j.status,j.expires_at from public.family_invitations j where j.school_id=l.school_id and j.family_student_link_id=l.id order by j.created_at desc limit 1)i on true
 where f.school_id=p_school_id and public.is_school_admin(p_school_id)
 order by f.family_name,s.full_name;
$$;
revoke all on function public.list_school_family_links(uuid) from public,anon;
grant execute on function public.list_school_family_links(uuid) to authenticated;

create function public.add_school_family_child(p_school_id uuid,p_family_id uuid,p_enrollment_id uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare pupil uuid; result uuid;
begin
 if not public.is_school_admin(p_school_id) or not public.can_staff_operate_enrollment(p_school_id,p_enrollment_id) then raise exception 'Access denied' using errcode='42501';end if;
 if not exists(select 1 from public.families where school_id=p_school_id and id=p_family_id and status='active') then raise exception 'Family not active' using errcode='22023';end if;
 select student_id into strict pupil from public.student_enrollments where school_id=p_school_id and id=p_enrollment_id;
 insert into public.family_student_links(school_id,family_id,student_id) values(p_school_id,p_family_id,pupil) returning id into result;
 return result;
end; $$;
revoke all on function public.add_school_family_child(uuid,uuid,uuid) from public,anon;
grant execute on function public.add_school_family_child(uuid,uuid,uuid) to authenticated;

create function public.reissue_family_invitation(p_school_id uuid,p_link_id uuid,p_token_hash text,p_email text)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare fam uuid; inv uuid;
begin
 if not public.is_school_admin(p_school_id) then raise exception 'Access denied' using errcode='42501';end if;
 if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' or length(btrim(p_email)) not between 5 and 254 or btrim(p_email) !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'Invalid invitation' using errcode='22023';end if;
 select family_id into fam from public.family_student_links where id=p_link_id and school_id=p_school_id and status='pending';
 if not found then raise exception 'Pending relationship not found' using errcode='22023';end if;
 perform 1 from public.families where id=fam and school_id=p_school_id and status='pending' for update;
 if not found then raise exception 'Pending family not found' using errcode='22023';end if;
 perform 1 from public.family_student_links where id=p_link_id and school_id=p_school_id and family_id=fam and status='pending' for update;
 if not found then raise exception 'Relationship not pending' using errcode='22023';end if;
 update public.family_invitations set status='revoked',revoked_at=now(),revoked_by=auth.uid() where school_id=p_school_id and family_id=fam and status='pending';
 insert into public.family_invitations(school_id,family_id,family_student_link_id,recipient_channel,recipient_email,token_hash,expires_at,invited_by)
 values(p_school_id,fam,p_link_id,'email',lower(btrim(p_email)),p_token_hash,now()+interval '48 hours',auth.uid()) returning id into inv;
 return inv;
end; $$;
revoke all on function public.reissue_family_invitation(uuid,uuid,text,text) from public,anon;
grant execute on function public.reissue_family_invitation(uuid,uuid,text,text) to authenticated;

-- Pre-authentication proof of possession: only a boolean is returned for a
-- high-entropy invitation token and its exact recipient. No directory access.
create function public.check_family_invitation(p_email text,p_token text)
returns boolean language sql stable security definer set search_path=public,extensions,pg_temp as $$
 select case when p_token is null or p_token !~ '^[0-9a-f]{64}$' or p_email is null or length(p_email)>254 then false
 else exists(select 1 from public.family_invitations i
 join public.families f on f.school_id=i.school_id and f.id=i.family_id
 join public.family_student_links l on l.school_id=i.school_id and l.family_id=i.family_id and l.id=i.family_student_link_id
 join public.schools s on s.id=i.school_id
 join public.user_profiles u on u.school_id=i.school_id and u.id=i.invited_by
 join public.school_staff t on t.school_id=i.school_id and t.user_id=u.id
 where i.token_hash=encode(digest(convert_to(p_token,'utf8'),'sha256'),'hex') and i.recipient_channel='email' and lower(i.recipient_email)=lower(btrim(p_email))
 and i.status='pending' and i.expires_at>now() and i.revoked_at is null and f.status='pending' and f.auth_user_id is null
 and l.status='pending' and s.status='active' and u.role='school_admin' and u.status='active' and t.staff_role='school_admin' and t.is_active) end;
$$;
revoke all on function public.check_family_invitation(text,text) from public,anon,authenticated;
grant execute on function public.check_family_invitation(text,text) to anon,authenticated;

-- Conversations are one verified family, child enrollment and active teacher.
-- No arbitrary participant injection, school-admin surveillance or recursive RLS.
create table public.family_teacher_threads(
 id uuid primary key default gen_random_uuid(),school_id uuid not null,enrollment_id uuid not null,
 family_id uuid not null,teacher_id uuid not null,opened_by text not null check(opened_by in ('family','teacher')),
 created_at timestamptz not null default now(),last_message_at timestamptz not null default now(),
 unique(school_id,id),unique(school_id,enrollment_id,family_id,teacher_id),
 foreign key(school_id,enrollment_id) references public.student_enrollments(school_id,id) on delete restrict,
 foreign key(school_id,family_id) references public.families(school_id,id) on delete restrict,
 foreign key(school_id,teacher_id) references public.school_staff(school_id,id) on delete restrict
);
create table public.family_teacher_messages(
 id uuid primary key default gen_random_uuid(),school_id uuid not null,thread_id uuid not null,
 sender_user_id uuid not null,sender_role text not null check(sender_role in ('family','teacher')),
 body text not null check(length(btrim(body)) between 1 and 2000),request_id uuid not null,
 created_at timestamptz not null default now(),unique(school_id,sender_user_id,request_id),
 foreign key(school_id,thread_id) references public.family_teacher_threads(school_id,id) on delete restrict,
 foreign key(school_id,sender_user_id) references public.user_profiles(school_id,id) on delete restrict
);
create index family_teacher_messages_thread_date on public.family_teacher_messages(thread_id,created_at,id);
create index family_teacher_threads_teacher on public.family_teacher_threads(school_id,teacher_id,last_message_at);
create index family_teacher_threads_family on public.family_teacher_threads(school_id,family_id,last_message_at);

-- Validity of the relationship from trusted rows (independent of caller).
create function public.family_teacher_relationship_valid(p_school uuid,p_enrollment uuid,p_family uuid,p_teacher uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.student_enrollments e
 join public.students s on s.school_id=e.school_id and s.id=e.student_id
 join public.academic_years y on y.school_id=e.school_id and y.id=e.academic_year_id
 join public.schools sc on sc.id=e.school_id
 join public.family_student_links l on l.school_id=e.school_id and l.student_id=e.student_id
 join public.families f on f.school_id=l.school_id and f.id=l.family_id
 join public.user_profiles fp on fp.school_id=f.school_id and fp.id=f.auth_user_id
 join public.school_staff t on t.school_id=e.school_id and t.id=p_teacher
 join public.user_profiles tp on tp.school_id=t.school_id and tp.id=t.user_id
 where e.school_id=p_school and e.id=p_enrollment and l.family_id=p_family
 and sc.status='active' and y.is_current and s.status='active' and e.status='active'
 and e.enrolled_at<=(now() at time zone 'Asia/Kolkata')::date and (e.ended_at is null or e.ended_at>=(now() at time zone 'Asia/Kolkata')::date)
 and l.status='verified' and f.status='active' and fp.role='family' and fp.status='active'
 and t.staff_role='teacher' and t.is_active and tp.role='teacher' and tp.status='active');
$$;
revoke all on function public.family_teacher_relationship_valid(uuid,uuid,uuid,uuid) from public,anon,authenticated;

create function public.can_access_family_teacher_thread(p_school uuid,p_thread uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.family_teacher_threads t
 join public.families f on f.school_id=t.school_id and f.id=t.family_id
 join public.school_staff ss on ss.school_id=t.school_id and ss.id=t.teacher_id
 join public.student_enrollments e on e.school_id=t.school_id and e.id=t.enrollment_id
 where t.school_id=p_school and t.id=p_thread
 and public.family_teacher_relationship_valid(t.school_id,t.enrollment_id,t.family_id,t.teacher_id)
 and (f.auth_user_id=auth.uid() or ss.user_id=auth.uid())
 and (t.opened_by='family' or exists(select 1 from public.teacher_class_assignments a where a.school_id=e.school_id and a.class_id=e.class_id and a.staff_id=t.teacher_id)));
$$;
revoke all on function public.can_access_family_teacher_thread(uuid,uuid) from public,anon;
grant execute on function public.can_access_family_teacher_thread(uuid,uuid) to authenticated;
alter table public.family_teacher_threads enable row level security;
alter table public.family_teacher_messages enable row level security;
revoke all on public.family_teacher_threads,public.family_teacher_messages from public,anon,authenticated;
grant select on public.family_teacher_threads,public.family_teacher_messages to authenticated;
create policy family_teacher_thread_read on public.family_teacher_threads for select to authenticated using(public.can_access_family_teacher_thread(school_id,id));
create policy family_teacher_message_read on public.family_teacher_messages for select to authenticated using(public.can_access_family_teacher_thread(school_id,thread_id));

create function public.get_family_message_contacts(p_enrollment_id uuid)
returns table(teacher_id uuid,teacher_name text,school_id uuid,family_id uuid)
language sql stable security definer set search_path=public,pg_temp as $$
 select t.id,t.full_name,c.school_id,public.current_active_family_id()
 from public.get_my_family_children() c join public.school_staff t on t.school_id=c.school_id
 join public.user_profiles p on p.school_id=t.school_id and p.id=t.user_id
 where c.enrollment_id=p_enrollment_id and t.staff_role='teacher' and t.is_active and p.role='teacher' and p.status='active'
 order by t.full_name,t.id;
$$;
revoke all on function public.get_family_message_contacts(uuid) from public,anon;
grant execute on function public.get_family_message_contacts(uuid) to authenticated;

create function public.get_teacher_message_contacts()
returns table(enrollment_id uuid,family_id uuid,teacher_id uuid,school_id uuid,pupil_name text,family_name text,class_name text)
language sql stable security definer set search_path=public,pg_temp as $$
 select e.id,f.id,t.id,e.school_id,s.full_name,f.family_name,c.name
 from public.school_staff t join public.teacher_class_assignments a on a.school_id=t.school_id and a.staff_id=t.id
 join public.student_enrollments e on e.school_id=a.school_id and e.class_id=a.class_id
 join public.students s on s.school_id=e.school_id and s.id=e.student_id
 join public.classes c on c.school_id=e.school_id and c.id=e.class_id
 join public.family_student_links l on l.school_id=e.school_id and l.student_id=e.student_id
 join public.families f on f.school_id=l.school_id and f.id=l.family_id
 where t.user_id=auth.uid() and public.is_assigned_teacher(e.school_id,e.class_id)
 and public.family_teacher_relationship_valid(e.school_id,e.id,f.id,t.id)
 order by c.name,s.full_name,f.family_name;
$$;
revoke all on function public.get_teacher_message_contacts() from public,anon;
grant execute on function public.get_teacher_message_contacts() to authenticated;

create function public.open_family_teacher_thread(p_school_id uuid,p_enrollment_id uuid,p_family_id uuid,p_teacher_id uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare origin text; result uuid; c uuid;
begin
 if not public.family_teacher_relationship_valid(p_school_id,p_enrollment_id,p_family_id,p_teacher_id) then raise exception 'Access denied' using errcode='42501';end if;
 select class_id into c from public.student_enrollments where school_id=p_school_id and id=p_enrollment_id;
 if public.current_active_family_id()=p_family_id then origin:='family';
 elsif public.is_assigned_teacher(p_school_id,c) and exists(select 1 from public.school_staff where school_id=p_school_id and id=p_teacher_id and user_id=auth.uid()) then origin:='teacher';
 else raise exception 'Access denied' using errcode='42501';end if;
 insert into public.family_teacher_threads(school_id,enrollment_id,family_id,teacher_id,opened_by)
 values(p_school_id,p_enrollment_id,p_family_id,p_teacher_id,origin)
 on conflict(school_id,enrollment_id,family_id,teacher_id) do update set opened_by=case when excluded.opened_by='family' then 'family' else family_teacher_threads.opened_by end returning id into result;
 return result;
end; $$;
revoke all on function public.open_family_teacher_thread(uuid,uuid,uuid,uuid) from public,anon;
grant execute on function public.open_family_teacher_thread(uuid,uuid,uuid,uuid) to authenticated;

create function public.list_my_conversations()
returns table(id uuid,school_id uuid,enrollment_id uuid,pupil_name text,counterpart text,last_message_at timestamptz)
language sql stable security definer set search_path=public,pg_temp as $$
 select t.id,t.school_id,t.enrollment_id,s.full_name,case when f.auth_user_id=auth.uid() then ss.full_name else f.family_name end,t.last_message_at
 from public.family_teacher_threads t join public.families f on f.school_id=t.school_id and f.id=t.family_id
 join public.school_staff ss on ss.school_id=t.school_id and ss.id=t.teacher_id
 join public.student_enrollments e on e.school_id=t.school_id and e.id=t.enrollment_id
 join public.students s on s.school_id=e.school_id and s.id=e.student_id
 where public.can_access_family_teacher_thread(t.school_id,t.id) order by t.last_message_at desc,t.id limit 500;
$$;
revoke all on function public.list_my_conversations() from public,anon;
grant execute on function public.list_my_conversations() to authenticated;

create function public.send_family_teacher_message(p_school_id uuid,p_thread_id uuid,p_body text,p_request_id uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare sender text; result uuid; old public.family_teacher_messages%rowtype;
begin
 if not public.can_access_family_teacher_thread(p_school_id,p_thread_id) then raise exception 'Access denied' using errcode='42501';end if;
 -- Lock the sender profile to serialize rate checks across their conversations.
 perform 1 from public.user_profiles where school_id=p_school_id and id=auth.uid() for update;
 select * into old from public.family_teacher_messages where school_id=p_school_id and sender_user_id=auth.uid() and request_id=p_request_id;
 if found then
  if old.thread_id=p_thread_id and old.body=btrim(p_body) then return old.id;end if;
  raise exception 'Request id already used' using errcode='22023';
 end if;
 if (select count(*) from public.family_teacher_messages where school_id=p_school_id and sender_user_id=auth.uid() and created_at>now()-interval '1 minute')>=20 then raise exception 'Message rate limit' using errcode='22023';end if;
 if not public.can_access_family_teacher_thread(p_school_id,p_thread_id) then raise exception 'Access denied' using errcode='42501';end if;
 select case when f.auth_user_id=auth.uid() then 'family' else 'teacher' end into sender from public.family_teacher_threads t join public.families f on f.school_id=t.school_id and f.id=t.family_id where t.id=p_thread_id and t.school_id=p_school_id;
 insert into public.family_teacher_messages(school_id,thread_id,sender_user_id,sender_role,body,request_id)
 values(p_school_id,p_thread_id,auth.uid(),sender,btrim(p_body),p_request_id) returning id into result;
 update public.family_teacher_threads set last_message_at=clock_timestamp() where id=p_thread_id and school_id=p_school_id;
 return result;
end; $$;
revoke all on function public.send_family_teacher_message(uuid,uuid,text,uuid) from public,anon;
grant execute on function public.send_family_teacher_message(uuid,uuid,text,uuid) to authenticated;

-- School and classroom publishing; teachers submit, MFA admins approve.
create table public.school_learning_posts(
 id uuid primary key default gen_random_uuid(),school_id uuid not null,academic_year_id uuid not null,class_id uuid,
 author_staff_id uuid not null,kind text not null check(kind in ('notice','homework','event','activity','lesson_recap','material')),
 title text not null check(length(btrim(title)) between 1 and 150),body text not null check(length(body)<=12000),
 due_date date, event_location text not null default '' check(length(event_location)<=200),
 status text not null default 'draft' check(status in ('draft','pending_approval','approved','changes_requested','archived')),
 review_note text not null default '' check(length(review_note)<=500),approved_by uuid,approved_at timestamptz,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(school_id,id),foreign key(school_id,academic_year_id) references public.academic_years(school_id,id) on delete restrict,
 foreign key(school_id,academic_year_id,class_id) references public.classes(school_id,academic_year_id,id) on delete restrict,
 foreign key(school_id,author_staff_id) references public.school_staff(school_id,id) on delete restrict,
 foreign key(school_id,approved_by) references public.user_profiles(school_id,id) on delete restrict,
 check(class_id is not null or kind in ('notice','event','activity'))
);
create index school_learning_posts_scope on public.school_learning_posts(school_id,academic_year_id,class_id,status,created_at desc);
create function public.can_read_learning_post(p_school uuid,p_post uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.school_learning_posts p join public.academic_years y on y.school_id=p.school_id and y.id=p.academic_year_id
 where p.school_id=p_school and p.id=p_post and (
 public.is_school_admin(p.school_id) or (
 y.is_current and (
 (p.class_id is not null and public.is_assigned_teacher(p.school_id,p.class_id) and (
 p.status='approved' or exists(select 1 from public.school_staff t where t.school_id=p.school_id and t.id=p.author_staff_id and t.user_id=auth.uid() and t.is_active)))
 or (p.status='approved' and p.class_id is null and public.current_user_school_id()=p.school_id and public.current_user_role()='teacher' and exists(select 1 from public.school_staff t where t.school_id=p.school_id and t.user_id=auth.uid() and t.staff_role='teacher' and t.is_active))
 or (p.status='approved' and exists(select 1 from public.get_my_family_children() c where c.school_id=p.school_id and c.academic_year_id=p.academic_year_id and (p.class_id is null or c.class_id=p.class_id)))
 ))));
$$;
revoke all on function public.can_read_learning_post(uuid,uuid) from public,anon;
grant execute on function public.can_read_learning_post(uuid,uuid) to authenticated;
alter table public.school_learning_posts enable row level security;
revoke all on public.school_learning_posts from public,anon,authenticated;
grant select on public.school_learning_posts to authenticated;
create policy learning_post_read on public.school_learning_posts for select to authenticated using(public.current_user_role() in ('teacher','school_admin') and public.can_read_learning_post(school_id,id));

create function public.save_learning_post(p_school_id uuid,p_year_id uuid,p_class_id uuid,p_kind text,p_title text,p_body text,p_due_date date,p_location text,p_id uuid default null,p_expected_updated_at timestamptz default null)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare staff uuid; result uuid; admin boolean:=public.is_school_admin(p_school_id);
begin
 if not admin and (p_class_id is null or not public.is_assigned_teacher(p_school_id,p_class_id)) then raise exception 'Access denied' using errcode='42501';end if;
 if not exists(select 1 from public.academic_years where school_id=p_school_id and id=p_year_id and is_current) then raise exception 'Year not current' using errcode='22023';end if;
 select id into staff from public.school_staff where school_id=p_school_id and user_id=auth.uid() and is_active;
 if staff is null then raise exception 'Access denied' using errcode='42501';end if;
 if p_id is null then
 insert into public.school_learning_posts(school_id,academic_year_id,class_id,author_staff_id,kind,title,body,due_date,event_location)
 values(p_school_id,p_year_id,p_class_id,staff,p_kind,btrim(p_title),btrim(p_body),p_due_date,btrim(coalesce(p_location,''))) returning id into result;
 else
 update public.school_learning_posts set title=btrim(p_title),body=btrim(p_body),due_date=p_due_date,event_location=btrim(coalesce(p_location,'')),updated_at=clock_timestamp()
 where id=p_id and school_id=p_school_id and academic_year_id=p_year_id and class_id is not distinct from p_class_id and kind=p_kind and (admin or author_staff_id=staff)
 and status in ('draft','changes_requested') and updated_at=p_expected_updated_at returning id into result;
 if not found then raise exception 'Post changed or is not editable' using errcode='40001';end if;
 end if;
 return result;
end; $$;
revoke all on function public.save_learning_post(uuid,uuid,uuid,text,text,text,date,text,uuid,timestamptz) from public,anon;
grant execute on function public.save_learning_post(uuid,uuid,uuid,text,text,text,date,text,uuid,timestamptz) to authenticated;
create function public.transition_learning_post(p_school_id uuid,p_post_id uuid,p_status text,p_note text,p_expected_updated_at timestamptz)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare p public.school_learning_posts%rowtype; admin boolean:=public.is_school_admin(p_school_id); author boolean;
begin
 select * into p from public.school_learning_posts where school_id=p_school_id and id=p_post_id for update;
 if not found or p.updated_at is distinct from p_expected_updated_at then raise exception 'Post changed or not found' using errcode='40001';end if;
 author:=exists(select 1 from public.school_staff t where t.school_id=p.school_id and t.id=p.author_staff_id and t.user_id=auth.uid() and t.is_active) and (admin or public.is_assigned_teacher(p.school_id,p.class_id));
 if not exists(select 1 from public.academic_years y where y.school_id=p.school_id and y.id=p.academic_year_id and y.is_current) then raise exception 'Year not current' using errcode='22023';end if;
 if not (admin or author) then raise exception 'Access denied' using errcode='42501';end if;
 if p_status='pending_approval' and p.status in ('draft','changes_requested') and (admin or author) then
  update public.school_learning_posts set status=p_status,review_note='',updated_at=clock_timestamp() where id=p.id;
 elsif admin and p_status in ('approved','changes_requested') and p.status='pending_approval' then
  update public.school_learning_posts set status=p_status,review_note=btrim(coalesce(p_note,'')),approved_by=case when p_status='approved' then auth.uid() end,approved_at=case when p_status='approved' then now() end,updated_at=clock_timestamp() where id=p.id;
 elsif admin and p_status='archived' and p.status='approved' then
  update public.school_learning_posts set status='archived',updated_at=clock_timestamp() where id=p.id;
 else raise exception 'Invalid status transition' using errcode='22023';end if;
 return true;
end; $$;
revoke all on function public.transition_learning_post(uuid,uuid,text,text,timestamptz) from public,anon;
grant execute on function public.transition_learning_post(uuid,uuid,text,text,timestamptz) to authenticated;

-- Check the exact approved post, linked enrollment and family on every write.
create table public.family_learning_responses(
 school_id uuid not null,post_id uuid not null,enrollment_id uuid not null,family_id uuid not null,
 response text not null check(response in ('read','done','not_done','attending','not_attending')),
 updated_at timestamptz not null default now(),
 primary key(school_id,post_id,enrollment_id,family_id),
 foreign key(school_id,post_id) references public.school_learning_posts(school_id,id) on delete restrict,
 foreign key(school_id,enrollment_id) references public.student_enrollments(school_id,id) on delete restrict,
 foreign key(school_id,family_id) references public.families(school_id,id) on delete restrict
);
alter table public.family_learning_responses enable row level security;
revoke all on public.family_learning_responses from public,anon,authenticated;
grant select on public.family_learning_responses to authenticated;
create policy learning_response_read on public.family_learning_responses for select to authenticated using(
 public.can_read_learning_post(school_id,post_id) and (public.is_school_admin(school_id) or public.can_staff_operate_enrollment(school_id,enrollment_id) or (family_id=public.current_active_family_id() and exists(select 1 from public.get_my_family_children() c where c.school_id=family_learning_responses.school_id and c.enrollment_id=family_learning_responses.enrollment_id)))
);
create function public.set_family_learning_response(p_post_id uuid,p_enrollment_id uuid,p_response text)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare p public.school_learning_posts%rowtype; fam uuid:=public.current_active_family_id(); c record;
begin
 if fam is null then raise exception 'Access denied' using errcode='42501';end if;
 select * into c from public.get_my_family_children() where enrollment_id=p_enrollment_id;
 if not found then raise exception 'Access denied' using errcode='42501';end if;
 select * into p from public.school_learning_posts where id=p_post_id and school_id=c.school_id and academic_year_id=c.academic_year_id and (class_id is null or class_id=c.class_id) and status='approved';
 if not found then raise exception 'Access denied' using errcode='42501';end if;
 if not ((p.kind='homework' and p_response in ('done','not_done')) or (p.kind in ('event','activity') and p_response in ('attending','not_attending')) or (p.kind in ('notice','material','lesson_recap') and p_response='read')) then raise exception 'Invalid response' using errcode='22023';end if;
 insert into public.family_learning_responses(school_id,post_id,enrollment_id,family_id,response) values(c.school_id,p_post_id,p_enrollment_id,fam,p_response)
 on conflict(school_id,post_id,enrollment_id,family_id) do update set response=excluded.response,updated_at=clock_timestamp();
 return true;
end; $$;
revoke all on function public.set_family_learning_response(uuid,uuid,text) from public,anon;
grant execute on function public.set_family_learning_response(uuid,uuid,text) to authenticated;
create function public.get_my_child_learning_posts(p_enrollment_id uuid)
returns table(id uuid,school_id uuid,kind text,title text,body text,due_date date,event_location text,created_at timestamptz,response text)
language sql stable security definer set search_path=public,pg_temp as $$
 select p.id,p.school_id,p.kind,p.title,p.body,p.due_date,p.event_location,p.created_at,r.response
 from public.get_my_family_children() c join public.school_learning_posts p on p.school_id=c.school_id and p.academic_year_id=c.academic_year_id and (p.class_id is null or p.class_id=c.class_id)
 left join public.family_learning_responses r on r.school_id=p.school_id and r.post_id=p.id and r.enrollment_id=c.enrollment_id and r.family_id=public.current_active_family_id()
 where c.enrollment_id=p_enrollment_id and p.status='approved' order by p.created_at desc,p.id limit 500;
$$;
revoke all on function public.get_my_child_learning_posts(uuid) from public,anon;
grant execute on function public.get_my_child_learning_posts(uuid) to authenticated;

commit;
