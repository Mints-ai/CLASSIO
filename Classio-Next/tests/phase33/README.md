# Phase 3.3 live authorization checks

Use the fixture query in the verified **classio-dev** SQL Editor. Copy the value in the single `phase33_fixtures` result cell as a JSON object to `tests/phase33/.env.fixtures.json` under `Classio-Next`. Keep that file local. The discovery query establishes fixture existence. Authorization evidence comes from the staff sessions below.

Review the Sunrise and Oakridge school IDs, staff identity links, current years, and synthetic pupils and families in the result. The seed allowlists select only known synthetic rows. If the hosted fixtures use different IDs or school codes, verify their provenance before selecting replacements. The harness expects the school codes in the fixture query. It reports a missing fixture as inconclusive.

## Local commands

From the CLASSIO repository root in an interactive PowerShell terminal:

```powershell
Set-Location Classio-Next
node --test tests/phase33/live-auth.test.mjs

# After fixture review, copy the project origin from the verified classio-dev
# dashboard. Include https:// and omit the trailing slash and any API path.
$classioDevOrigin = 'https://<classio-dev-project-ref>.supabase.co'
node --env-file=.env.local tests/phase33/live-auth.mjs admin-aal2 $classioDevOrigin tests/phase33/.env.fixtures.json
node --env-file=.env.local tests/phase33/live-auth.mjs admin-aal1 $classioDevOrigin tests/phase33/.env.fixtures.json
node --env-file=.env.local tests/phase33/live-auth.mjs teacher $classioDevOrigin tests/phase33/.env.fixtures.json
```

Use the existing dependencies, Supabase mode and publishable key. The harness checks the independently supplied HTTPS project origin against the configuration before prompting or requesting anything. Enter the development staff email and password in the hidden prompts. Only the AAL2 run asks for a current authenticator code, using a previously verified factor. Use a new code if one was just used. AAL1 stops at password authentication. Each command uses a fresh in-memory client. Use Ctrl+C to cancel a prompt. Keep terminal tracing and HTTP capture off.

Only case identifiers and sanitized result metadata are written to standard output. Exit code `0` means the run passed, `1` means at least one assertion failed, and `2` means evidence is incomplete. RLS filtering is HTTP 200 with count zero against a known fixture. Permission errors such as SQLSTATE `42501` are recorded explicitly. Failed authentication, unavailable rows and missing positive controls provide no passing evidence.

Use the AAL2 run first to verify own-school rows. Then run the negative tests against the same fixture snapshot. Review unassigned tests alongside the assigned-class and enrollment positives. The harness covers the direct Data API portion of T01–T07. For the route portion, sign in privately in separate browser profiles and verify teacher `/management` redirects to `/teacher`, AAL1 administrator `/management` redirects to `/mfa`, and AAL2 administrator `/management` renders the authorized shell. T08, lifecycle changes, and demo write-method checks remain under separate approval.

## Temporary teacher assignment

Use an existing recognized synthetic assignment if discovery already returns one with a current pupil. If the development teacher has **zero assignments**, choose one of the two Sunrise current classes below with an exclusively synthetic active roster. Leave the other class unassigned. Confirm an active synthetic pupil exists in each. Generate a unique assignment UUID locally with `New-Guid`. Fill and review the paired cleanup block before adding the fixture. Use only after explicit mutation approval.

```sql
-- INSERT. Substitute IDs from the reviewed manifest and your new UUID.
do $$
declare
  v_assignment constant uuid := '<new_assignment_uuid>';
  v_school constant uuid := '<sunrise_school_uuid>';
  v_year constant uuid := '<current_sunrise_year_uuid>';
  v_class constant uuid := '<chosen_synthetic_class_uuid>';
  v_staff constant uuid := '<development_teacher_staff_uuid>';
  v_user constant uuid := '<development_teacher_auth_uuid>';
  v_rows integer;
begin
  insert into public.teacher_class_assignments
    (id, school_id, academic_year_id, class_id, staff_id, is_primary)
  select v_assignment, v_school, v_year, v_class, v_staff, false
  from public.school_staff st
  join public.user_profiles p
    on (p.school_id, p.id, p.role) = (st.school_id, st.user_id, st.staff_role)
  join public.schools s on s.id = st.school_id
  join public.classes c on c.school_id = s.id and c.id = v_class
  join public.academic_years y on (y.school_id, y.id) = (c.school_id, c.academic_year_id)
  where st.id = v_staff and st.user_id = v_user and st.school_id = v_school
    and st.staff_role = 'teacher' and st.is_active
    and p.status = 'active' and p.email = 'dev.teacher@sunrise.example.edu'
    and s.code = 'SUNRISE-01' and s.status = 'active'
    and y.id = v_year and y.is_current
    and c.id in ('ac202600-0000-0000-0000-000000000001',
                 'ac202600-0000-0000-0000-000000000002')
    and not exists (
      select 1 from public.teacher_class_assignments a
      where a.school_id = v_school and a.staff_id = v_staff
    )
    and exists (
      select 1 from public.student_enrollments e join public.students p2
        on (p2.school_id, p2.id) = (e.school_id, e.student_id)
      where e.school_id = v_school and e.academic_year_id = v_year and e.class_id = v_class
        and e.status = 'active' and p2.status = 'active' and e.enrolled_at <= current_date
        and (e.ended_at is null or e.ended_at >= current_date)
        and e.student_id in ('51111111-0000-0000-0000-000000000001',
                             '51111111-0000-0000-0000-000000000002',
                             '51111111-0000-0000-0000-000000000003')
    )
    and not exists (
      select 1 from public.student_enrollments e
      where e.school_id = v_school and e.academic_year_id = v_year and e.class_id = v_class
        and e.student_id not in ('51111111-0000-0000-0000-000000000001',
                                 '51111111-0000-0000-0000-000000000002',
                                 '51111111-0000-0000-0000-000000000003')
    );
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then raise exception 'Expected exactly one synthetic assignment'; end if;
end $$;
```

Rerun discovery before executing assigned-class checks. Use the same IDs for cleanup.

```sql
-- CLEANUP. Run only for the assignment inserted above.
do $$
declare v_rows integer;
begin
  delete from public.teacher_class_assignments
  where id = '<new_assignment_uuid>'::uuid
    and school_id = '<sunrise_school_uuid>'::uuid
    and academic_year_id = '<current_sunrise_year_uuid>'::uuid
    and class_id = '<chosen_synthetic_class_uuid>'::uuid
    and staff_id = '<development_teacher_staff_uuid>'::uuid
    and is_primary = false;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then raise exception 'Expected exactly one temporary assignment to be removed'; end if;
end $$;
```

Rerun discovery after cleanup and confirm the temporary UUID is absent and the original assignment set matches the first snapshot. If the guarded delete fails, inspect the exact ID before taking any further action.
