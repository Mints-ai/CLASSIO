# Stage D and T08 operator runbook

These commands are prepared for review. Run the remote steps only after approval. Use the verified **classio-dev** project. Preserve the temporary Class 4A assignment throughout this run. Keep the Stage C family-device check recorded as inconclusive.

## 1. Run one lifecycle case

From the CLASSIO root, set up an interactive PowerShell terminal:

```powershell
Set-Location Classio-Next
$devOrigin = 'https://<classio-dev-project-ref>.supabase.co'
$fixtures = 'tests/phase33/.env.fixtures.json'
```

Use the refreshed Stage C JSON. The lifecycle runner checks for the temporary Class 4A assignment and the assigned synthetic enrollment. It opens one in-memory session before the status change and checks the access token is unchanged at each checkpoint. The browser keeps its own pre-existing session for the route checks. Enter credentials only in the masked prompts or normal sign-in UI.

| Case in SQL | Command after setting the variables |
|---|---|
| `teacher-staff` | `node --env-file=.env.local tests/phase33/live-auth.mjs teacher $devOrigin $fixtures lifecycle-staff` |
| `admin-staff` | `node --env-file=.env.local tests/phase33/live-auth.mjs admin-aal2 $devOrigin $fixtures lifecycle-staff` |
| `teacher-profile` | `node --env-file=.env.local tests/phase33/live-auth.mjs teacher $devOrigin $fixtures lifecycle-profile` |
| `admin-profile` | `node --env-file=.env.local tests/phase33/live-auth.mjs admin-aal2 $devOrigin $fixtures lifecycle-profile` |
| `school` | Run both `node --env-file=.env.local tests/phase33/live-auth.mjs teacher $devOrigin $fixtures lifecycle-school` and `node --env-file=.env.local tests/phase33/live-auth.mjs admin-aal2 $devOrigin $fixtures lifecycle-school` in separate terminals with the same variables. Run one school apply and restore for both sessions. |

1. Open [lifecycle-status.sql](lifecycle-status.sql) in the SQL Editor. Run `verify` and retain its two-row baseline privately. School and profiles must be `active`, staff must be `true`, and `temporary_assignment_preserved` must be `true`. Prepare two copies with the same `v_case`, one with `v_action = 'apply'` and one with `v_action = 'restore'`. Keep the restore copy ready before starting. Coordinate the school case with other development users.
2. Start the command for the target role. Wait for all `D.baseline.*` checks to pass and the command to pause. Verify the browser baseline in the corresponding authenticated browser. For the school case, both roles must pass both baselines before changing the row.
3. Run the `apply` copy. Verify the returned rows show only the selected change. Type `APPLIED` into each waiting runner and review the direct Data API results **before** the browser denial check.
4. Use the browser probe below. Then run the `restore` copy immediately, including if authentication expires, a check fails, or the test is interrupted. If restore reports a mismatch, inspect the exact rows in `verify` before changing anything else. Resolve restoration before starting another case.
5. Confirm the SQL output matches the original values and the assignment is preserved. Type `RESTORED` into each runner and verify all `D.restored.*` checks. Repeat the browser positive control. Keep a redacted case record with the matching SQL state, direct API results, and browser result.

### Browser probe

Run in DevTools on the already signed-in local CLASSIO page. Use `/teacher` for the teacher and `/management` for the administrator. Use `expectedError = null` for baseline and restored, `"inactive_or_missing_staff"` for staff/profile denial, or `"suspended_school"` for school denial. This background fetch follows redirects without mounting the login page's sign-out effect. It prints a case outcome and HTTP status.

```js
await (async () => {
  const path = "/teacher";
  const expectedError = null;
  const res = await fetch(path, { credentials: "same-origin", cache: "no-store" });
  const url = new URL(res.url);
  const workspace = (await res.text()).includes("Verified Live Session");
  const pass = res.ok && url.origin === location.origin && (
    expectedError === null
      ? !res.redirected && url.pathname === path && workspace
      : res.redirected && url.pathname === "/login" &&
        url.searchParams.get("error") === expectedError && !workspace
  );
  console.log("D.workspace", pass ? "PASS" : "FAIL", res.status);
})();
```

### Expected direct Data API results

| Phase | Operational records and helpers | Permitted metadata |
|---|---|---|
| Baseline and restored | Target class, temporary assignment, synthetic pupil and enrollment return one row. Admin also reads the Sunrise family control. Role-specific helpers return `true`. | Own profile, own staff, school and current year return one row. |
| Staff row disabled | Operational reads return HTTP 200 with zero rows. Role-specific helpers return `false`. | Own active profile, own disabled staff row, school and current year remain readable. |
| Profile disabled | Operational reads return HTTP 200 with zero rows. Role-specific helpers return `false`. | Own profile is readable at status `disabled`. Own staff, school and year are filtered. |
| School suspended | Operational reads return HTTP 200 with zero rows for both roles. Role-specific helpers return `false`. | Own active profile remains readable. Own staff, school and year are filtered. |

A changed or expired token, a direct HTTP 401, and a browser redirect to generic sign-in are insufficient evidence of lifecycle denial. Restore the case before retrying. The metadata probe is read-only. Existing self-profile update grants are outside the live mutation checks.

## 2. Run T08 separately after approval

[t08-fixtures.sql](t08-fixtures.sql) creates exactly two unbound synthetic pending families, one per school. They have no users, guardian contacts, child links, invitations or devices. Do not reuse existing families or the existing pending invitation. Use `verify` first and expect zero rows. Run `setup` after approval and confirm the result has two pending and unbound rows. Keep the `cleanup` copy ready. The Stage C JSON is still the staff identity preflight. It does not need the T08 family rows.

Use the same PowerShell variables as above:

```powershell
node --env-file=.env.local tests/phase33/live-auth.mjs admin-aal2 $devOrigin $fixtures t08
node --env-file=.env.local tests/phase33/live-auth.mjs admin-aal1 $devOrigin $fixtures t08
node --env-file=.env.local tests/phase33/live-auth.mjs teacher $devOrigin $fixtures t08
```

Type `T08` at the hidden confirmation prompt only after both fixtures have been verified. The runner requests `admin_set_family_status(..., 'active')` on pending fixtures. This particular transition is blocked by the lifecycle guard even for an authorized administrator.

| Session and target | Expected result |
|---|---|
| Sunrise AAL2 admin → Sunrise pending fixture | Own-school admin helper is true and the pending row is visible. RPC reaches the lifecycle guard and returns `P0005` (HTTP 500). The row remains pending. |
| Sunrise AAL2 admin → Oakridge pending fixture | `42501` (HTTP 403). |
| Sunrise AAL1 admin → Sunrise pending fixture | Own-school admin helper is false. RPC returns `42501` (HTTP 403). |
| Sunrise teacher → Sunrise pending fixture | Own-school admin helper is false. RPC returns `42501` (HTTP 403). |

HTTP 500 passes only when this authorized probe returns the exact `P0005` SQLSTATE. Other HTTP 500 responses and missing targets (`P0002`) are inconclusive. [Supabase Data API error codes](https://supabase.com/docs/guides/api/rest/postgrest-error-codes)

The privileged fixture query establishes existence and state only. After the probes, rerun `verify` and confirm both rows remain pending and unbound. Then run `cleanup`. The transaction deletes only the two exact disposable rows and refuses deletion if either row has changed or acquired dependencies. Expect zero rows after cleanup. This validates the agreed T08 family-status entry point. Link, invitation and device lifecycle RPCs are separate surfaces.
