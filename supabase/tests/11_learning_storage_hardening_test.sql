-- ============================================================================
-- CLASSIO Test 11: Private Learning Storage Hardening & Cleanup
-- ============================================================================
-- Verifies:
--   1. finalize_learning_attachment() rejects mismatched Storage object MIME.
--   2. finalize_learning_attachment() rejects oversized Storage object size.
--   3. finalize_learning_attachment() succeeds when Storage metadata matches.
--   4. cleanup_stale_pending_attachments() cancels orphaned pending records.
-- ============================================================================

begin;

set local role authenticated;
set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';

do $$
declare
  s uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  y uuid := 'aa202600-0000-0000-0000-000000000002';
  c uuid := 'ac202600-0000-0000-0000-000000000001';
  p uuid;
  a1 record;
  a2 record;
  a3 record;
begin
  p := public.save_learning_post(s, y, c, 'material', 'Storage validation post', '', null, '');
  select * into strict a1 from public.register_learning_attachment(s, p, 'doc1.pdf', 'application/pdf', 1024);
  select * into strict a2 from public.register_learning_attachment(s, p, 'doc2.pdf', 'application/pdf', 1024);
  select * into strict a3 from public.register_learning_attachment(s, p, 'orphan.pdf', 'application/pdf', 512);

  perform set_config('classio_test.p', p::text, true);
  perform set_config('classio_test.a3', a3.id::text, true);

  -- 1. Mismatched MIME metadata must be rejected
  insert into storage.objects (bucket_id, name, metadata)
  values ('classio-learning', a1.object_path, '{"mimetype":"video/mp4","size":1024}'::jsonb);

  begin
    perform public.finalize_learning_attachment(a1.id);
    raise exception 'ASSERTION FAILED: Finalized attachment with mismatched MIME' using errcode = 'P9999';
  exception
    when invalid_parameter_value then null;
  end;

  -- 2. Oversized metadata must be rejected
  insert into storage.objects (bucket_id, name, metadata)
  values ('classio-learning', a2.object_path, '{"mimetype":"application/pdf","size":30000000}'::jsonb);

  begin
    perform public.finalize_learning_attachment(a2.id);
    raise exception 'ASSERTION FAILED: Finalized attachment exceeding 25 MB limit' using errcode = 'P9999';
  exception
    when invalid_parameter_value then null;
  end;

  -- 3. Matching metadata succeeds
  reset role;
  update storage.objects
     set metadata = '{"mimetype":"application/pdf","size":1024}'::jsonb
   where bucket_id = 'classio-learning'
     and name = a1.object_path;

  set local role authenticated;
  set local request.jwt.claims to '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}';
  if not public.finalize_learning_attachment(a1.id) then
    raise exception 'ASSERTION FAILED: Valid attachment metadata failed to finalize' using errcode = 'P9999';
  end if;
end $$;

-- 4. Privileged cleanup cancels stale orphaned pending attachments
reset role;
do $$
declare
  v_a3 uuid := current_setting('classio_test.a3')::uuid;
  v_cancelled integer;
  v_status text;
begin
  update public.learning_attachments
     set created_at = now() - interval '48 hours'
   where id = v_a3;

  v_cancelled := public.cleanup_stale_pending_attachments(interval '24 hours');
  if v_cancelled < 1 then
    raise exception 'ASSERTION FAILED: Expected stale orphaned attachment to be cancelled' using errcode = 'P9999';
  end if;

  select status into strict v_status from public.learning_attachments where id = v_a3;
  if v_status <> 'cancelled' then
    raise exception 'ASSERTION FAILED: Expected status=cancelled, got %', v_status using errcode = 'P9999';
  end if;
end $$;

rollback;
