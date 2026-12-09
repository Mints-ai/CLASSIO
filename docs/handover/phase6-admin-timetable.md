# Administrator timetable editor validation

The administrator timetable uses the original demo class and day selectors,
period list, and add, edit and remove dialogs. Demo uses its browser-local
timetable store. Live uses the authenticated school and current academic year,
active teachers assigned to the selected class, and the existing
`save_timetable_period` and `remove_timetable_period` RPCs. The administrator
route and database still enforce AAL2. An editor retains the original revision
through refresh, so a stale save or removal cannot overwrite a newer change.

## Local verification

From `Classio-Next` run:

```powershell
$phase33 = @(Get-ChildItem tests/phase33 -Filter '*.test.mjs' | ForEach-Object FullName)
node --import ./tests/register-loader.mjs --test tests/phase3-auth.test.mjs tests/live-academics.test.mjs tests/teacher-timetable.test.mjs tests/admin-timetable.test.mjs @phase33
npm.cmd run typecheck -- --incremental false
git diff --check
```

The administrator tests cover shared editor wiring, demo/live separation,
current-context filtering, add/edit/remove RPC payloads, overlap and stale
responses, and duplicate submission protection. The RPC responses are
simulated. The existing [Phase 6 SQL suite](../../supabase/tests/06_timetable_candidate_test.sql)
is for an isolated PostgreSQL test environment.

On 9 December 2026, all 42 offline tests, TypeScript and Git whitespace
checks passed. In an isolated local Chrome session, the demo editor passed
add, overlap rejection, edit, persistence after reload, stale-edit rejection
after a simulated concurrent browser-store change, and removal. The
administrator live adapter was verified with mocked RPC responses. Docker's
local PostgreSQL test environment was unavailable, so the Phase 6 PostgreSQL
suite was not rerun.

## Hosted Sunrise smoke · 9 December 2026

The AAL2 Sunrise administrator opened **Timetable** in `classio-dev`,
added a temporary period and confirmed it persisted. Overlap rejection and
stale edit rejection were observed. The operator confirmed rejection of a
stale removal and success of a fresh removal. The final read-only check
returned `remaining = 0` for the recorded fixture ID.

Hosted cross-school and historical timetable visibility remain untested.

## Hosted browser checklist for a future rerun

**Any further hosted writes require separate approval.** Use only the personal
`classio-dev` synthetic environment and an existing authorized administrator
and assigned teacher. The test creates one temporary period through the UI.
No new staff, assignment or migration is needed. Confirm both browser sessions
in separate disposable profiles. Use actual credentials privately.

1. In the SQL Editor, use the
   [Phase 6 discovery queries](phase6-timetable.md#read-only-fixture-discovery)
   to confirm a current synthetic class and active teacher assignment. Inspect
   the chosen day and time for class, teacher or room conflicts before
   selecting a slot. Record the school/year/class/teacher UUIDs and the
   existing periods in scope. Capture only synthetic control IDs and statuses.
2. Before MFA, a fresh administrator workspace request should lead to MFA.
   After completing TOTP, confirm **AAL2**. In **Timetable**, check the class
   selector, weekday controls and day list. Open **Add period** and verify the
   teacher selector lists active teachers assigned to that class. An ordinary
   teacher account should have the read-only teacher timetable.
3. Create one period titled `ADM-TT-QA-20261209` in the preflighted slot.
   Verify the resulting row remains after refresh. Record its exact UUID and
   `updated_at` via the SQL Editor query below.
4. Attempt to add a second period in the exact same class/time slot using
   the title `ADM-TT-QA-20261209-OVERLAP`. Expect overlap feedback and no
   extra row. Cancel the dialog. If the operation unexpectedly succeeds,
   record the returned row's exact UUID and stop the sequence for review
   and cleanup.
5. Open **Edit** for the marked period in two tabs of the same authorized
   session. In tab A, change only its title to `ADM-TT-QA-20261209-EDIT` and
   save. In tab B, submit the dialog originally opened before tab A saved.
   Expect stale feedback and no overwrite. Close and reopen after refresh.
   To check a stale removal, open **Remove** in one tab, edit the description
   in the other tab, and then confirm the older removal. Expect stale
   feedback and the row to remain.
6. Reopen the fresh **Remove** dialog and confirm. Expect the single marked
   period to disappear after refresh. Use the independent postflight SELECT
   to verify zero rows for the recorded fixture UUIDs. Review original
   timetable controls and confirm their IDs and revisions match the baseline.
7. Check the reference desktop and narrow layouts in both themes. Verify
   the form and confirmation actions, class/day selection, keyboard dismissal
   and absence of demo records, Reset demo and role-switch controls in live.

### Verification and guarded cleanup

Fill the four scope UUIDs locally. Save the discovered row ID and its exact
latest revision for each marked row. This query is read-only.

```sql
select id, title, updated_at
from public.school_timetable_periods
where (school_id, academic_year_id, class_id, teacher_id) =
      ('<school UUID>'::uuid, '<year UUID>'::uuid, '<class UUID>'::uuid, '<teacher UUID>'::uuid)
  and title in ('ADM-TT-QA-20261209', 'ADM-TT-QA-20261209-EDIT', 'ADM-TT-QA-20261209-OVERLAP');
```

Prefer the fresh AAL2 UI removal. If it is unavailable and cleanup is
separately approved, use the guarded SQL once per known fixture UUID. Capture
the latest title and revision and fill the expected values before running.
The guard rolls back if the exact row no longer matches.

```sql
begin;
do $$
declare
  fixture_id constant uuid := '<exact fixture UUID>';
  fixture_title constant text := '<exact current fixture title>';
  revision constant timestamptz := '<exact current updated_at>';
  affected integer;
begin
  if fixture_title not in ('ADM-TT-QA-20261209', 'ADM-TT-QA-20261209-EDIT', 'ADM-TT-QA-20261209-OVERLAP')
  then raise exception 'Unexpected fixture marker'; end if;
  delete from public.school_timetable_periods
  where id = fixture_id and title = fixture_title and updated_at = revision
    and (school_id, academic_year_id, class_id, teacher_id) =
        ('<school UUID>'::uuid, '<year UUID>'::uuid, '<class UUID>'::uuid, '<teacher UUID>'::uuid);
  get diagnostics affected = row_count;
  if affected <> 1 then raise exception 'Expected exactly one unchanged fixture period'; end if;
end $$;
commit;
```

Run the read-only verification again and verify exact IDs independently:

```sql
select count(*) as remaining
from public.school_timetable_periods
where id in ('<exact recorded fixture UUID>'::uuid);
```

Expect zero. If more than one temporary row was created, include every
recorded fixture UUID in the postflight. Preserve the original assignments
and periods.
