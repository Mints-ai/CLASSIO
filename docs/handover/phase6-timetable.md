# Phase 6 timetable and family integration

The next workflow is weekly timetable management for school administrators,
assigned teachers and verified families. The migration was applied manually on classio-dev on 3 December 2026.

- Uses the existing school, current academic year, class and teacher assignment
  identifiers rather than hard-coded demo IDs.
- Each period has day, start/end minutes in school-local time, subject, title,
  optional room and description.
- PostgreSQL GiST exclusion constraints reject overlapping class, teacher and
  normalized nonempty room bookings, including concurrent requests.
- Only MFA-authorized administrators can write via the audited role-checking RPC
  contract. Optimistic timestamps reject stale edits. Teacher and verified
  current-child family reads use school-scoped RLS. No anonymous access.
- Assigned teachers must be active when a period is saved. Existing timetable
  references prevent deleting a teacher-class assignment until its periods
  are removed or reassigned; confirm this lifecycle choice with the team.
- Requires the standard PostgreSQL btree_gist extension. The extension was available and the migration passed the hosted rollback trial. Reconcile previous migration history before running CLI migration pushes.

## Validation

Applied the four existing migrations and synthetic seed in an isolated PGlite
database, then applied the timetable/family migration. Both existing
phase 5 tests and the checked-in phase 6 test passed. Tested class, teacher and
case-insensitive room overlaps, adjacent periods, stale updates, teacher write
denial, verified family access and cross-school read denial. Also smoke-tested
administrator MFA denial and assigned teacher visibility.

Hosted schema verified: RLS, no anon SELECT, three exclusion constraints.
Live staff and family timetable UI is wired locally. Full hosted user-session
functional testing remains outstanding. No timetable sample rows were inserted.

## Teacher timetable UI integration

The teacher timetable now renders the original demo grid, weekly period list
and detail dialog in both modes. The demo dashboard still supplies its
locally persisted week, class options and open-period data. The live teacher
adapter uses the existing authenticated server loader and current-year class
scope. It maps only rows from that school, year and assigned class set. The
teaching view lists the signed-in teacher's lessons. The class view lists
the permitted lessons for the selected assignment. The live week uses school
local dates in Asia/Kolkata, and teacher names come from authorized data.

The teacher view is read-only. Explicit denial, no current year, no assigned
classes, an empty schedule and query failures have separate handling. Refresh
uses the staff shell's existing logout guard. Period details close when their
row disappears or the class or session context changes. Live mode has no demo
data fallback or timetable persistence in browser storage. Administrator
editing and the family timetable use their existing views.

### Focused regression

From `Classio-Next` in PowerShell:

```powershell
$phase33 = @(Get-ChildItem tests/phase33 -Filter '*.test.mjs' | ForEach-Object FullName)
node --import ./tests/register-loader.mjs --test tests/phase3-auth.test.mjs tests/live-academics.test.mjs tests/teacher-timetable.test.mjs @phase33
npm.cmd run typecheck -- --incremental false
```

The added offline coverage exercises row mapping and scoping, empty and failed
reads, mode selection, period details and refresh behavior with controlled
inputs. Existing tests cover authorization, MFA, demo API isolation, logout
fallback and both teacher polling mechanisms.

On 8 December 2026, all 38 offline tests and the TypeScript check passed.
Local Chrome comparison against the accepted checkpoint matched demo grid
geometry, measured background colors, period labels and dialog content at
1440 × 1000 and 390 × 844 in light and dark modes. Both schedule views and the
period dialog were exercised. The live staff presentation also rendered with
synthetic inputs at those widths and themes in an isolated local preview.
That preview did not authenticate or exercise hosted RLS. The live timetable
keeps the verified-session panel and refresh control, so its surrounding
layout has more vertical content than demo.

### Hosted acceptance still required

**Operator-confirmed Sunrise smoke, 9 December 2026.** The signed-in teacher
saw the no-assignment state, including after Retry. Temporary Class 4A period
`TT-QA-20261208` appeared in both **My Teaching Schedule** and **My Class**,
and its details matched. Cleanup returned **0 / 0 / 0** and the browser
returned to the no-assignment state. Hosted cross-school and historical
timetable visibility remain untested.

The local configuration matches the pinned `classio-dev` project. The ignored
post-cleanup manifest identifies an active unassigned Sunrise development
teacher and an active Oakridge teacher with a primary assignment. The manifest
does not inventory periods, and the Oakridge account's sign-in availability
has not been established. Use existing synthetic rows and existing credentials
where available. The app confirmation uses authenticated browser sessions.
Use the SQL Editor query only to discover positive and negative controls.

#### Read-only fixture discovery

In the **classio-dev** SQL Editor, run the following and keep the result locally.
Prefer a current assignment with `own_periods > 0`. An assigned class with
`class_periods = 0` is an empty-schedule control. A foreign or historical row
is a demonstrable negative control only if its existence is confirmed first.

```sql
begin read only;

select s.code, st.id as staff_id, y.id as year_id, y.is_current,
       c.id as class_id, c.grade_code, a.is_primary,
       count(t.id) as class_periods,
       count(t.id) filter (where t.teacher_id = st.id) as own_periods
from public.school_staff st
join public.schools s on s.id = st.school_id
join public.user_profiles p on (p.school_id, p.id, p.role) = (s.id, st.user_id, st.staff_role)
left join public.teacher_class_assignments a on (a.school_id, a.staff_id) = (s.id, st.id)
left join public.academic_years y on (y.school_id, y.id) = (s.id, a.academic_year_id)
left join public.classes c on (c.school_id, c.academic_year_id, c.id) = (s.id, y.id, a.class_id)
left join public.school_timetable_periods t
  on (t.school_id, t.academic_year_id, t.class_id) = (s.id, y.id, c.id)
where st.id in ('26d26ac5-45f0-43f3-a670-98ae555791df', 'bbbbbbbb-0000-0000-0000-000000000002')
  and st.staff_role = 'teacher' and st.is_active
  and p.status = 'active' and s.status = 'active'
group by s.code, st.id, y.id, y.is_current, c.id, c.grade_code, a.is_primary
order by s.code, y.is_current desc nulls last, c.grade_code;

select s.code, y.id as year_id, y.is_current, count(t.id) as period_count
from public.schools s
join public.academic_years y on y.school_id = s.id
left join public.school_timetable_periods t on (t.school_id, t.academic_year_id) = (s.id, y.id)
where s.id in ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002')
group by s.code, y.id, y.is_current
order by s.code, y.is_current desc;

rollback;
```

Once a synthetic class is confirmed, capture its expected display fields
using the exact discovered IDs. Retain period names and IDs privately.

```sql
select id, teacher_id, day_of_week, start_minute, end_minute, subject, title, room, description
from public.school_timetable_periods
where school_id = '<verified school UUID>'
  and academic_year_id = '<verified current year UUID>'
  and class_id = '<verified class UUID>'
order by day_of_week, start_minute;
```

#### Authenticated browser smoke

Use the existing Supabase-mode server on `localhost:3000` if still running,
or start it from `Classio-Next` with
`npm.cmd run dev -- --webpack --hostname localhost --port 3000`. Verify the
local environment points to `classio-dev` and displays **SCHOOL PORTAL**.
Use a separate disposable browser profile for each teacher. Enter credentials
privately. In DevTools Network, enable **Preserve log** and **Disable cache**.
Capture statuses and counts without including cookie or authorization headers.

1. Sign in as the unassigned Sunrise teacher. Verify the authorized Teacher
   workspace and open **Timetable**. Expect **You have no class assignments in
   the current academic year**, with no calendar rows. **Retry** should
   recheck and keep the state if assignments are still absent.
2. Sign in as the confirmed assigned teacher. Open **Timetable** and compare
   **My teaching schedule** and **My Class** to the locally captured rows.
   The former contains only the teacher's own periods. The latter includes
   permitted peer periods for the selected class. Verify subject, title, day,
   time, class and room in the grid, list or period dialog as applicable.
   **Assigned teacher** is expected when a peer's name is unavailable.
3. Switch classes and return via another sidebar view. Confirm the previous
   dialog is closed. Click **Refresh** and compare the new result. A known
   unassigned, foreign and historical period should remain absent. Mark
   controls without a confirmed source row as untested. A genuinely empty
   assigned schedule shows **No periods scheduled this week**. No demo
   period, Reset demo or unrestricted role switch should appear.
4. For a deterministic timetable read failure, use a local test transport
   that fails only the timetable SELECT while leaving Auth and other loaders
   reachable. Expect **The live timetable could not be loaded** with no
   sample rows or stale dialog. Release the failure and press **Retry**.
   DevTools browser request blocking alone cannot intercept the server's
   Supabase SELECT. The offline suite already covers this failure path.
   If the optional period is created and then removed with approval, its
   removal also enables a real refresh test while the detail dialog is open.
5. In a disposable profile, manually click **Sign out**. Expect POST
   `/api/auth/logout` HTTP 200, navigation to login, and a fresh `/teacher`
   request to require sign-in. For dual failure, sign back in and block
   `*localhost:3000/api/auth/logout*` and
   `*dinylquxvuusxlspkhyk.supabase.co/auth/v1/logout*` in DevTools Request
   blocking. Sign out and expect the error, the live workspace to stay open,
   and retry to become available. Observe the 15-second workspace refresh
   and, with **Messages** open, the 10-second conversation poll recover.
   Immediate blocking may fail too quickly to prove prolonged suppression.
   Offline tests cover suppression during a held request. Remove both rules
   before retrying and confirm normal logout.

#### Optional positive control after separate approval

Run this only if discovery finds no usable existing assigned-teacher period
and the Sunrise teacher's no-assignment baseline has been observed. The
transaction creates one non-primary assignment and one marked period. It
aborts on drift in the staff, profile, school, class or year, on any prior
assignment for this teacher, or on a timetable overlap. Keep the setup output
locally for cleanup. Do not change the chosen slot if the preflight fails
without reviewing the alternative.

```sql
begin;
do $$
declare
  s constant uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  y constant uuid := 'aa202600-0000-0000-0000-000000000002';
  c constant uuid := 'ac202600-0000-0000-0000-000000000001';
  t constant uuid := '26d26ac5-45f0-43f3-a670-98ae555791df';
begin
  perform 1 from public.school_staff st
  join public.user_profiles p on (p.school_id, p.id, p.role) = (s, st.user_id, st.staff_role)
  join public.schools sch on sch.id = s
  join public.academic_years yr on (yr.school_id, yr.id) = (s, y)
  join public.classes cl on (cl.school_id, cl.academic_year_id, cl.id) = (s, y, c)
  where st.school_id = s and st.id = t
    and st.user_id = '42b2f5db-a153-4fc1-b2cf-3980c8b6c52e'
    and st.staff_role = 'teacher' and st.is_active and p.status = 'active'
    and sch.status = 'active' and yr.is_current and cl.grade_code = '4A'
  for update of st;
  if not found then raise exception 'Fixture identity or current class changed'; end if;
  if exists (select 1 from public.teacher_class_assignments where staff_id = t)
  then raise exception 'Expected unassigned teacher'; end if;
  if exists (
    select 1 from public.school_timetable_periods
    where school_id = s and academic_year_id = y and day_of_week = 7
      and (class_id = c or teacher_id = t) and start_minute < 1080 and end_minute > 1035
  ) then raise exception 'Synthetic fixture slot is occupied'; end if;

  insert into public.teacher_class_assignments
    (id, school_id, academic_year_id, class_id, staff_id, is_primary)
  values ('630fea85-3145-4df1-b721-a19088ed0c11', s, y, c, t, false);

  insert into public.school_timetable_periods
    (id, school_id, academic_year_id, class_id, teacher_id, day_of_week,
     start_minute, end_minute, subject, title, room, description)
  values ('80ffdbc2-7f57-4f12-b87a-e44a3242a441', s, y, c, t, 7,
          1035, 1080, 'Fixture reading', 'TT-QA-20261208', '', 'Disposable teacher timetable control');
end $$;

select a.id as assignment_id, t.id as period_id, a.is_primary, t.updated_at
from public.teacher_class_assignments a
join public.school_timetable_periods t
  on (t.school_id, t.academic_year_id, t.class_id, t.teacher_id)
     = (a.school_id, a.academic_year_id, a.class_id, a.staff_id)
where a.id = '630fea85-3145-4df1-b721-a19088ed0c11'
  and t.id = '80ffdbc2-7f57-4f12-b87a-e44a3242a441';
commit;
```

Verify one non-primary assignment and one period in the setup result.
Repeat the read-only discovery query. Expect `own_periods = 1` for Sunrise
Class 4A. After the browser checks, substitute the exact captured setup
`updated_at` timestamp below. Cleanup fails closed if the period changed or
the assignment gained another dependent period. Keep the dialog open during
the approved cleanup if validating that the next teacher refresh closes it.

```sql
begin;
do $$
declare
  s constant uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
  y constant uuid := 'aa202600-0000-0000-0000-000000000002';
  c constant uuid := 'ac202600-0000-0000-0000-000000000001';
  t constant uuid := '26d26ac5-45f0-43f3-a670-98ae555791df';
  n integer;
begin
  delete from public.school_timetable_periods
  where id = '80ffdbc2-7f57-4f12-b87a-e44a3242a441'
    and (school_id, academic_year_id, class_id, teacher_id) = (s, y, c, t)
    and (day_of_week, start_minute, end_minute) = (7, 1035, 1080)
    and subject = 'Fixture reading' and title = 'TT-QA-20261208'
    and room = '' and description = 'Disposable teacher timetable control'
    and updated_at = '<exact setup updated_at>'::timestamptz;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Expected exactly one original fixture period'; end if;

  delete from public.teacher_class_assignments
  where id = '630fea85-3145-4df1-b721-a19088ed0c11'
    and (school_id, academic_year_id, class_id, staff_id) = (s, y, c, t)
    and is_primary = false;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Expected exactly one non-primary fixture assignment'; end if;
end $$;
commit;

select
  (select count(*) from public.school_timetable_periods
   where id = '80ffdbc2-7f57-4f12-b87a-e44a3242a441') as fixture_periods,
  (select count(*) from public.teacher_class_assignments
   where id = '630fea85-3145-4df1-b721-a19088ed0c11') as fixture_assignments,
  (select count(*) from public.teacher_class_assignments
   where staff_id = '26d26ac5-45f0-43f3-a670-98ae555791df') as sunrise_teacher_assignments;
```

Expect `0 / 0 / 0`. Rerun discovery and compare the Oakridge primary and
other baseline assignments. If any check differs, stop and review the
result before making another change.
