-- Candidate migration for private learning materials; depends on communications.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('classio-learning','classio-learning',false,26214400,array['application/pdf','video/mp4','video/webm']);
create table public.learning_attachments(
 id uuid primary key default gen_random_uuid(),school_id uuid not null,post_id uuid not null,
 object_path text not null unique,filename text not null check(length(filename) between 1 and 180),
 mime_type text not null check(mime_type in ('application/pdf','video/mp4','video/webm')),
 size_bytes integer not null check(size_bytes between 1 and 26214400),
 status text not null default 'pending' check(status in ('pending','ready','cancelled')),
 created_at timestamptz not null default now(),
 foreign key(school_id,post_id) references public.school_learning_posts(school_id,id) on delete restrict
);
create index learning_attachments_post_idx on public.learning_attachments(school_id,post_id);
alter table public.learning_attachments enable row level security;
revoke all on public.learning_attachments from public,anon,authenticated;
-- No direct table access; use scoped metadata projection below.
create function public.can_manage_learning_attachment(p_school uuid,p_post uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.school_learning_posts p
 join public.academic_years y on y.school_id=p.school_id and y.id=p.academic_year_id
 where p.school_id=p_school and p.id=p_post and y.is_current and p.status in ('draft','changes_requested')
 and (public.is_school_admin(p.school_id) or (public.is_assigned_teacher(p.school_id,p.class_id) and exists(select 1 from public.school_staff t where t.school_id=p.school_id and t.id=p.author_staff_id and t.user_id=auth.uid() and t.is_active))));
$$;
revoke all on function public.can_manage_learning_attachment(uuid,uuid) from public,anon,authenticated;

create function public.register_learning_attachment(p_school_id uuid,p_post_id uuid,p_filename text,p_mime text,p_size integer)
returns table(id uuid,object_path text) language plpgsql security definer set search_path=public,pg_temp as $$
declare aid uuid:=gen_random_uuid(); path text; suffix text;
begin
 perform 1 from public.school_learning_posts where school_id=p_school_id and school_learning_posts.id=p_post_id for update;
 if not public.can_manage_learning_attachment(p_school_id,p_post_id) then raise exception 'Access denied' using errcode='42501';end if;
 if (select count(*) from public.learning_attachments a where a.school_id=p_school_id and a.post_id=p_post_id and a.status<>'cancelled')>=10 then raise exception 'Maximum ten attachments per post' using errcode='22023';end if;
 suffix:=case p_mime when 'application/pdf' then '.pdf' when 'video/mp4' then '.mp4' when 'video/webm' then '.webm' else null end;
 if suffix is null then raise exception 'Unsupported file format' using errcode='22023';end if;
 path:=p_school_id::text||'/'||p_post_id::text||'/'||aid::text||suffix;
 insert into public.learning_attachments(id,school_id,post_id,object_path,filename,mime_type,size_bytes)
 values(aid,p_school_id,p_post_id,path,btrim(p_filename),p_mime,p_size);
 return query select aid,path;
end; $$;
revoke all on function public.register_learning_attachment(uuid,uuid,text,text,integer) from public,anon;
grant execute on function public.register_learning_attachment(uuid,uuid,text,text,integer) to authenticated;

create function public.can_upload_learning_object(p_path text)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.learning_attachments a where a.object_path=p_path and a.status='pending' and public.can_manage_learning_attachment(a.school_id,a.post_id));
$$;
create function public.can_read_learning_object(p_path text)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.learning_attachments a where a.object_path=p_path and a.status='ready' and public.can_read_learning_post(a.school_id,a.post_id));
$$;
create function public.can_remove_learning_object(p_path text)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.learning_attachments a where a.object_path=p_path and a.status in ('pending','ready') and public.can_manage_learning_attachment(a.school_id,a.post_id));
$$;
revoke all on function public.can_upload_learning_object(text),public.can_read_learning_object(text),public.can_remove_learning_object(text) from public,anon;
grant execute on function public.can_upload_learning_object(text),public.can_read_learning_object(text),public.can_remove_learning_object(text) to authenticated;
create policy classio_learning_object_insert on storage.objects for insert to authenticated
with check(bucket_id='classio-learning' and public.can_upload_learning_object(name));
create policy classio_learning_object_select on storage.objects for select to authenticated
using(bucket_id='classio-learning' and (public.can_read_learning_object(name) or public.can_remove_learning_object(name)));
create policy classio_learning_object_delete on storage.objects for delete to authenticated
using(bucket_id='classio-learning' and public.can_remove_learning_object(name));

create function public.finalize_learning_attachment(p_attachment_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.learning_attachments%rowtype;
begin
 select * into a from public.learning_attachments where id=p_attachment_id;
 if not found then raise exception 'Attachment not found' using errcode='42501';end if;
 perform 1 from public.school_learning_posts where school_id=a.school_id and id=a.post_id for update;
 if not public.can_manage_learning_attachment(a.school_id,a.post_id) then raise exception 'Access denied' using errcode='42501';end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='classio-learning' and o.name=a.object_path) then raise exception 'Upload not complete' using errcode='22023';end if;
 update public.learning_attachments set status='ready' where id=a.id and status='pending';
 return found;
end; $$;
create function public.cancel_learning_attachment(p_attachment_id uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.learning_attachments%rowtype;
begin
 select * into a from public.learning_attachments where id=p_attachment_id;
 if not found then raise exception 'Attachment not found' using errcode='42501';end if;
 perform 1 from public.school_learning_posts where school_id=a.school_id and id=a.post_id for update;
 if not public.can_manage_learning_attachment(a.school_id,a.post_id) then raise exception 'Access denied' using errcode='42501';end if;
 if exists(select 1 from storage.objects o where o.bucket_id='classio-learning' and o.name=a.object_path) then raise exception 'Remove the object through Storage first' using errcode='22023';end if;
 update public.learning_attachments set status='cancelled' where id=a.id and status in ('pending','ready');
 return found;
end; $$;
revoke all on function public.finalize_learning_attachment(uuid),public.cancel_learning_attachment(uuid) from public,anon;
grant execute on function public.finalize_learning_attachment(uuid),public.cancel_learning_attachment(uuid) to authenticated;

create function public.get_learning_attachments(p_school_id uuid,p_post_id uuid)
returns table(id uuid,object_path text,filename text,mime_type text,size_bytes integer,status text)
language sql stable security definer set search_path=public,pg_temp as $$
 select a.id,a.object_path,a.filename,a.mime_type,a.size_bytes,a.status from public.learning_attachments a
 where a.school_id=p_school_id and a.post_id=p_post_id and public.can_read_learning_post(a.school_id,a.post_id)
 and (a.status='ready' or (a.status='pending' and public.can_manage_learning_attachment(a.school_id,a.post_id)))
 order by a.created_at,a.id;
$$;
revoke all on function public.get_learning_attachments(uuid,uuid) from public,anon;
grant execute on function public.get_learning_attachments(uuid,uuid) to authenticated;

create function public.guard_learning_post_attachments()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.status in ('pending_approval','approved') and old.status is distinct from new.status then
 if exists(select 1 from public.learning_attachments a where a.school_id=new.school_id and a.post_id=new.id and a.status='pending') then raise exception 'Finish or cancel pending attachments first' using errcode='22023';end if;
 if new.kind='material' and not exists(select 1 from public.learning_attachments a where a.school_id=new.school_id and a.post_id=new.id and a.status='ready') and length(btrim(new.body))=0 then raise exception 'Material must contain text or a completed attachment' using errcode='22023';end if;
 end if;
 return new;
end; $$;
revoke all on function public.guard_learning_post_attachments() from public,anon,authenticated;
create trigger guard_learning_post_attachments before update of status on public.school_learning_posts for each row execute function public.guard_learning_post_attachments();
commit;
