-- classio-dev only. Review in verify mode. Use setup and cleanup only after approval.
begin;
set local lock_timeout = '5s';

do $$
declare
  v_action constant text := 'verify'; -- verify | setup | cleanup
  v_sunrise constant uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  v_oakridge constant uuid := 'bbbbbbbb-0000-0000-0000-000000000002';
  v_fixture record;
  v_rows integer;
begin
  if v_action not in ('verify', 'setup', 'cleanup') then
    raise exception 'Unknown T08 fixture action';
  end if;
  if v_action = 'verify' then return; end if;

  for v_fixture in
    select * from (values
      ('22a0eb39-446b-443f-8334-1c0fd706317d'::uuid, v_sunrise, 'SUNRISE-01'),
      ('b3f5fcab-a365-44e0-9d19-6430b87cab06'::uuid, v_oakridge, 'OAKRIDGE-02')
    ) as f(id, school_id, school_code)
  loop
    perform 1 from public.schools
    where id = v_fixture.school_id and code = v_fixture.school_code
      and (v_action = 'cleanup' or status = 'active')
    for share;
    if not found then raise exception 'T08 school fixture preflight failed'; end if;

    if v_action = 'setup' then
      insert into public.families (id, school_id, family_code, family_name, status)
      values (v_fixture.id, v_fixture.school_id, 'PHASE33-T08', 'Synthetic Phase 3.3 T08', 'pending');
    else
      perform 1 from public.families
      where id = v_fixture.id and school_id = v_fixture.school_id
        and family_code = 'PHASE33-T08' and family_name = 'Synthetic Phase 3.3 T08'
        and status = 'pending' and auth_user_id is null and activated_at is null
      for update;
      if not found
         or exists (select 1 from public.family_guardians where family_id = v_fixture.id)
         or exists (select 1 from public.family_student_links where family_id = v_fixture.id)
         or exists (select 1 from public.student_guardian_links where family_id = v_fixture.id)
         or exists (select 1 from public.family_invitations where family_id = v_fixture.id)
         or exists (select 1 from public.family_devices where family_id = v_fixture.id) then
        raise exception 'T08 fixture missing, changed or linked; cleanup stopped';
      end if;

      delete from public.families
      where id = v_fixture.id and school_id = v_fixture.school_id
        and family_code = 'PHASE33-T08' and family_name = 'Synthetic Phase 3.3 T08'
        and status = 'pending' and auth_user_id is null and activated_at is null;
    end if;
    get diagnostics v_rows = row_count;
    if v_rows <> 1 then raise exception 'Expected one T08 fixture row per school'; end if;
  end loop;
end $$;

commit;

select id, school_id, family_code, status,
       auth_user_id is null and activated_at is null as unbound
from public.families
where id in ('22a0eb39-446b-443f-8334-1c0fd706317d', 'b3f5fcab-a365-44e0-9d19-6430b87cab06')
order by school_id;
