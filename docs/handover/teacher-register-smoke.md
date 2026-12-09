# Teacher register smoke test

The first slice shares the teacher register layout across demo and live.
Demo continues to persist marks in the browser. Live uses authenticated
staff loaders, the current-year assigned roster, and
`record_pupil_attendance`. The teacher read policy and write RPC both
use the current Asia/Kolkata school date. Selecting a different date
produces no roster or write action. Historical registers require a separate
backend decision.

## Before an approved classio-dev run

Use a disposable browser profile and the synthetic `classio-dev` project.
Privately sign in with an active teacher whose current-year class assignment
and one active synthetic pupil enrollment have been confirmed. Prefer an
existing assignment. A previously cleaned-up fixture is not an assigned
positive control. Do not run this write test without separate approval.

Use the SQL Editor only to confirm fixture state and verify the result.
The signed-in browser is the evidence for application authorization. Use the
exact synthetic school and enrollment IDs from approved fixture discovery.
Record the original row and its status privately. Prefer a pupil whose status
is already recorded for that date, so the mark can be restored via the same UI.

```sql
select attendance_date, status, recorded_by, updated_at
from public.pupil_attendance
where school_id = '<verified synthetic school UUID>'::uuid
  and enrollment_id = '<verified synthetic enrollment UUID>'::uuid
  and attendance_date = (now() at time zone 'Asia/Kolkata')::date;
```

If the query returns no row, use a different synthetic pupil or arrange
separate approval for exact-row cleanup before writing. Saving **Not marked**
creates a row and does not restore an originally absent row.

## Browser checklist

1. Confirm **Verified Live Session** and **Teacher**, then open **Attendance**.
   Select the assigned class and today's date in India time. Expect the
   authorized roster and its saved marks. Test an existing empty assigned
   class if available. Expect **No active enrolled pupils in this class**.
2. Select a different date. Expect the today-only message, no pupil rows,
   and disabled saving. Return to today's date.
3. Choose a different mark for the synthetic pupil. The row should distinguish
   **Saved** from **Pending**. Click **Save attendance** once. In DevTools
   Network confirm the call to `record_pupil_attendance` succeeds. Keep
   authentication headers and cookies out of evidence.
4. Use **Refresh**, then reload the page and reselect the same class and date.
   Expect the new mark to load from Supabase. Rerun the read-only query to
   confirm the single authorized row.
5. For a controlled failed save, block only requests matching
   `*/rest/v1/rpc/record_pupil_attendance*` in DevTools, select a different
   mark and click **Save attendance**. Expect an error, the same saved mark,
   and the attempted mark still pending. Remove the block and refresh.
6. Restore the exact original status via the UI and verify it with the same
   query. The audit timestamp and recorder reflect the restoration write.
   If another operator changed the row during the test, stop and review the
   change before restoring. Confirm the live view shows no demo pupils.
