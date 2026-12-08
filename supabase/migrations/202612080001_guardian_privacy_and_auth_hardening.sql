-- ============================================================================
-- CLASSIO Migration 202612080001: Guardian Privacy & Authorization Hardening
-- ============================================================================
-- Addresses W3 / Section 7.1 guardian-data privacy & authorization gaps:
--   1. Require active family status (f.status = 'active') in
--      is_teacher_authorized_for_guardian() so suspended/archived families'
--      guardian contacts are blocked from teachers on direct table SELECTs.
--   2. Restrict direct SELECT on public.student_guardian_links to non-note
--      columns so internal safeguarding/custody notes are never exposed to
--      family accounts via PostgREST.
--   3. Provide an AAL2 school_admin RPC (get_admin_student_guardian_links)
--      for authorized administrative access to safeguarding notes.
-- ============================================================================

create or replace function public.is_teacher_authorized_for_guardian(
  p_school_id uuid,
  p_family_id uuid,
  p_guardian_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.family_guardians fg
    join public.families f
      on f.school_id = fg.school_id
     and f.id = fg.family_id
     and f.status = 'active'
    join public.family_student_links fsl
      on fsl.school_id = fg.school_id
     and fsl.family_id = fg.family_id
     and fsl.status = 'verified'
    where fg.school_id = p_school_id
      and fg.family_id = p_family_id
      and fg.id = p_guardian_id
      and public.is_teacher_for_student(fsl.school_id, fsl.student_id)
      and not exists (
        select 1
        from public.student_guardian_links sgl_r
        where sgl_r.school_id = fg.school_id
          and sgl_r.student_id = fsl.student_id
          and sgl_r.guardian_id = fg.id
          and sgl_r.contact_role = 'custody_restricted'
      )
      and (
        fg.is_primary_contact = true
        or exists (
          select 1
          from public.student_guardian_links sgl
          where sgl.school_id = fg.school_id
            and sgl.student_id = fsl.student_id
            and sgl.family_id = fg.family_id
            and sgl.guardian_id = fg.id
            and sgl.contact_role in ('primary', 'emergency', 'pickup')
        )
      )
  );
$$;

-- Remove table-wide SELECT on student_guardian_links and re-grant without `notes`
-- so families can read verified contact roles without accessing safeguarding notes.
revoke select on public.student_guardian_links from authenticated;
grant select (id, school_id, student_id, family_id, guardian_id, contact_role, created_at)
  on public.student_guardian_links to authenticated;

create or replace function public.get_admin_student_guardian_links(
  p_school_id uuid,
  p_student_id uuid default null
)
returns table (
  id uuid,
  school_id uuid,
  student_id uuid,
  family_id uuid,
  guardian_id uuid,
  contact_role text,
  notes text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_school_admin(p_school_id) then
    raise exception 'School administrator AAL2 access required' using errcode = '42501';
  end if;

  return query
  select
    sgl.id,
    sgl.school_id,
    sgl.student_id,
    sgl.family_id,
    sgl.guardian_id,
    sgl.contact_role,
    sgl.notes,
    sgl.created_at
  from public.student_guardian_links sgl
  where sgl.school_id = p_school_id
    and (p_student_id is null or sgl.student_id = p_student_id)
  order by sgl.created_at asc;
end;
$$;

revoke all on function public.get_admin_student_guardian_links(uuid, uuid) from public, anon;
grant execute on function public.get_admin_student_guardian_links(uuid, uuid) to authenticated;
