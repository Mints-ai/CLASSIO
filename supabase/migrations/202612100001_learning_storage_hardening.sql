-- ============================================================================
-- CLASSIO Migration 202612100001: Private Learning Storage Hardening
-- ============================================================================
-- Addresses W5 acceptance gates:
--   1. Validate Storage object metadata (mimetype and size) in
--      finalize_learning_attachment() when populated by managed Storage API.
--   2. Add privileged cleanup_stale_pending_attachments() helper for
--      interrupted-upload cleanup and retention dry runs.
-- ============================================================================

create or replace function public.finalize_learning_attachment(p_attachment_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  a public.learning_attachments%rowtype;
  v_obj record;
  v_mime text;
  v_size_text text;
  v_size bigint;
begin
  select * into a from public.learning_attachments where id = p_attachment_id;
  if not found then
    raise exception 'Attachment not found' using errcode = '42501';
  end if;

  perform 1 from public.school_learning_posts where school_id = a.school_id and id = a.post_id for update;
  if not public.can_manage_learning_attachment(a.school_id, a.post_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select o.id, o.metadata
    into v_obj
  from storage.objects o
  where o.bucket_id = 'classio-learning'
    and o.name = a.object_path;

  if not found then
    raise exception 'Upload not complete' using errcode = '22023';
  end if;

  v_mime := nullif(btrim(coalesce(v_obj.metadata->>'mimetype', '')), '');
  if v_mime is not null and v_mime <> a.mime_type then
    raise exception 'Uploaded file type does not match registered attachment' using errcode = '22023';
  end if;

  v_size_text := nullif(btrim(coalesce(v_obj.metadata->>'size', '')), '');
  if v_size_text is not null then
    if v_size_text !~ '^[0-9]+$' then
      raise exception 'Invalid uploaded file size metadata' using errcode = '22023';
    end if;
    v_size := v_size_text::bigint;
    if v_size < 1 or v_size > 26214400 then
      raise exception 'Uploaded file size exceeds allowed limit' using errcode = '22023';
    end if;
  end if;

  update public.learning_attachments
     set status = 'ready'
   where id = a.id
     and status = 'pending';

  return found;
end;
$$;

create or replace function public.cleanup_stale_pending_attachments(
  p_older_than interval default interval '24 hours'
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cancelled integer;
begin
  update public.learning_attachments a
     set status = 'cancelled'
   where a.status = 'pending'
     and a.created_at < now() - p_older_than
     and not exists (
       select 1
       from storage.objects o
       where o.bucket_id = 'classio-learning'
         and o.name = a.object_path
     );

  get diagnostics v_cancelled = row_count;
  return v_cancelled;
end;
$$;

revoke all on function public.cleanup_stale_pending_attachments(interval) from public, anon, authenticated;
