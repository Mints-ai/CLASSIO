# Security validation checkpoint

**Phase 3.3 accepted for the development milestone.** Post-fix logout, E10 demo enrolment API isolation, E11 core demo workflows, restored-mode staff smoke and fixture cleanup are complete on the foundation snapshot. The separate `f81acf0` integration evidence follows below. [Closeout checklist](phase33-closeout.md)

## Shared teacher timetable review

Reviewed 8 December 2026 on the working changes based on `f475974`.

| Evidence | Result and scope |
| --- | --- |
| Source review | Demo and live teacher routes render the same calendar, period list and detail dialog. Demo retains local persistence. Live reads depend on the signed-in teacher, current year and assigned class set. No synthetic fallback is present. The shared presentation carries no Supabase or demo storage dependency. |
| Local automated rerun | 38/38 passed across Phase 3, Phase 3.3, live academics and teacher timetable tests. TypeScript, Git whitespace and Webpack production build passed. The build used inert loopback backend settings. |
| Local browser evidence from implementation | Demo before/after geometry, measured background colors, period labels and dialog content matched at desktop and narrow widths in both themes. Live presentation rendered with synthetic inputs in an isolated preview. |
| Local signed-out HTTP smoke | `/login` returned 200 and showed SCHOOL PORTAL. `/teacher` redirected to login with 307. `GET /api/demo/state` returned 403 with no-store. |
| Hosted read-only evidence | Local settings matched the pinned `classio-dev` origin. An anonymous timetable read with the publishable key returned HTTP 401 and SQLSTATE 42501. No authenticated user was involved. |
| Authenticated hosted smoke · operator confirmed 9 December 2026 | The signed-in Sunrise teacher saw the expected no-assignment state, including after Retry. Temporary Class 4A period `TT-QA-20261208` appeared in **My Teaching Schedule** and **My Class**, and its details matched. Cleanup returned **0 / 0 / 0**. The browser returned to the no-assignment state. |
| Hosted coverage limits | Cross-school and historical timetable visibility remain untested. Authenticated demo isolation, logout failure recovery and polling were outside this smoke. Query failure and stale-dialog behavior have controlled offline coverage. |

The operator removed the temporary period and its non-primary assignment.
The cleanup counts are for the fixture period, fixture assignment and total
Sunrise development teacher assignments, in that order.
[Teacher timetable runbook](phase6-timetable.md#hosted-acceptance-still-required)

## Administrator timetable hosted smoke · 9 December 2026

| Evidence | Result and scope |
| --- | --- |
| Hosted browser · Sunrise AAL2 | The administrator opened **Timetable** in `classio-dev`, added a temporary period and confirmed it persisted. Overlap rejection and stale edit rejection were observed. |
| Hosted removal · operator confirmed | A stale removal was rejected. A fresh removal succeeded. |
| Final read-only check | Returned `remaining = 0` for the recorded fixture ID. |
| Coverage limits | The Phase 6 PostgreSQL suite was not rerun. Hosted cross-school and historical timetable visibility remain untested. |

[Administrator timetable runbook](phase6-admin-timetable.md)

## Phase 8 development acceptance for 48227c6

The open merge combines `1a62701` and pinned Phase 8 commit `48227c6`. Acceptance is limited to the development checkpoint and the evidence below. [Phase 8 handover and release gates](phase8-communications.md#development-integration-acceptance)

| Evidence | Confirmed result |
| --- | --- |
| Local automated validation | **33/33** offline tests passed (15 Phase 3, 13 Phase 3.3, five live-academics). TypeScript, Webpack production build, Git whitespace and merge-marker checks passed. Incoming migration contents were preserved. |
| Hosted catalog · operator verified | All **41 checks returned MATCH**. All **26** expected function signatures and inspected security settings matched. All **seven** policies were present, with no unexpected policies identified in the inspected scope. The attachment guard was present and enabled. The `classio-learning` bucket was private, with a **25 MiB** limit and PDF, MP4 and WebM support. |
| Staff browser · operator verified | Teacher AAL1 sign-in passed. Administrator MFA/AAL2 sign-in and workspace checks were manually confirmed. Teacher Messages and Learning &amp; Notices rendered. The 10-second message poll and 15-second workspace refresh returned HTTP 200. Dual logout failure showed the expected error and stayed on the workspace. Both polls recovered, and successful logout responses returned HTTP 200. |
| Demo and live isolation · operator verified | Demo parent-to-teacher messaging passed. Zero Supabase requests appeared in the 13 captured demo requests. `PHASE8-ISOLATION-TEST` was absent from live teacher Messages, and live Learning &amp; Notices displayed no demo records. The synthetic message persisted on return to demo. The operator restored Supabase mode on `localhost:3000`. |

Prolonged pending-logout polling suppression has automated coverage only. Final profile-menu controls, administrator same-origin Families isolation and supplementary route-denial checks were not independently captured. The hosted check covers catalog state, leaving function-body correctness and real-role authorization unverified. SQL suites 08 and 09 were not rerun for this integration. The hosted migration ledger still requires reconciliation.

## Combined integration acceptance for f81acf0

Merge commit `1a62701` combines `a3fc334` and `f81acf0`. The following evidence applies to that earlier checkpoint.

| Evidence | Result and scope |
| --- | --- |
| Automated local validation | **32/32** passed (15 Phase 3, 12 Phase 3.3, five live-academics). TypeScript and whitespace checks passed. The Webpack production build passed with loopback backend settings. Pending teacher logout polling suppression is covered by the mocked regression test. |
| Hosted catalog · operator verified | Both required PostgreSQL extensions were installed. All 24 expected tables were present with RLS enabled. Expected constraints, indexes, policies, grants and function signatures were verified. The migration ledger was absent. These observations verify catalog state and leave runtime authorization and function-body correctness open. |
| Hosted fixtures · operator verified | Synthetic fixtures and the post-cleanup assignment baseline were preserved. |
| Live browser · operator verified | Teacher AAL1 and administrator AAL2 workspaces rendered. Normal logout, browser fallback, dual-failure handling and successful retry were verified for both staff roles. Teacher refresh recovery was observed. Polling suppression during an in-flight logout was not separately observed in the browser. |
| Demo browser · operator verified | Two-way parent–teacher messages, role switching and persistence passed. Demo network isolation was manually confirmed. Same-origin mode switching and live logout preserved demo messages. Supabase mode was restored on `localhost:3000`. |

Supplementary route restrictions, intermediate MFA challenge behavior and other uncaptured per-request status, header or navigation evidence are unverified in this combined run. Earlier foundation evidence remains scoped to its original snapshot. Full live operational testing, hosted ledger reconciliation and the [UI parity review](phase33-closeout.md#subsequent-live-validation-and-visual-parity) remain open.

### Known demo defects

- Reset demo resets dashboard state while retaining `classio-shared-messages-v1`. The mount/event sync is append-only and dashboard snapshots retain copies, so messages can reappear. The exact trigger in the observed sidebar run was not captured.
- The demo teacher inbox groups by pupil. Replies copy the latest parent message's teacher ID while using the hardcoded author Meera Joseph. This can put a Meera reply in Rohan's conversation. Both demo defects remain open and are outside this integration's acceptance.

## Automated checks run for this handover

From `Classio-Next`:

```powershell
node --import ./tests/register-loader.mjs --test tests/phase3-auth.test.mjs tests/phase33/*.test.mjs
npm.cmd run typecheck -- --incremental false
git diff --check
```

**27/27 offline tests passed** (15 Phase 3 authentication tests, five Phase 3.3 harness tests and seven logout regression tests). TypeScript type checking and `git diff --check` passed. The logout tests cover server confirmation, fallback success and failure, retry, concurrent clicks, both UI integrations, and expiry of chunked Auth cookies with the Supabase SDK and mocked transport. The prior initial demo regression was reported as **10/10**. E11 results are recorded separately below.

## Live operator results and retained evidence

The table records operator results. Where available, the underlying evidence includes supplied Data API, browser console, Network or SQL verification output. The closeout did not rerun live sessions or execute database writes.

| Check | Actual result |
| --- | --- |
| Initial staff browser checks | Administrator 8/8 and teacher 9/9 passed. |
| Stage C · Direct Supabase authorization | Administrator AAL2 33/33, administrator AAL1 12/12, teacher 42 passed and one inconclusive. The family-device test lacked a fixture. Zero authorization failures were reported. |
| Stage D · Lifecycle | **198/198 Data API assertions** and **18/18 browser assertions**. Covered disabling either staff row, disabling either profile and suspending Sunrise for both roles. The same authenticated session lost operational access and recovered after restoring the original state. Permitted metadata matched the documented policy. |
| T08 · Family status RPC | Three unauthorized operations returned `403 / 42501`. The own-school AAL2 lifecycle guard returned `500 / P0005` and passed after the harness expectation was corrected. Both disposable families stayed pending and unbound. Cleanup completed and the independent query returned zero rows. |
| E01–E04 · Demo API matrix | All 20 method/session combinations returned `403` with the expected disabled response and `Cache-Control: no-store`. No response issued `classio_demo`. Sessions tested were signed out, teacher AAL1, admin AAL1 and admin AAL2. |
| E05 · Existing demo browser data | All ten assertions passed, five per staff role. Synthetic browser state survived reload without rendering in either staff workspace. The student route showed the unavailable screen. Both profiles independently showed zero demo API requests in DevTools Network. |
| E06 · Normal logout before the correction | Teacher AAL1 and administrator AAL2 both used the actual Sign out button. Both logout POSTs returned `200`, both navigated to `/login`, and all eight fresh route checks passed. The administrator response included Auth cookie expiry with `Max-Age=0`. Response bodies were unverified. The demo login key remained in storage. |
| E07A · Browser fallback before the correction | DevTools blocked the local logout POST. Browser Supabase logout returned `204`. The teacher landed on `/login` and all four fresh route checks passed. |
| E07B · Dual failure before the correction | Both logout requests were blocked. The staff handler still reached `router.replace("/login")` and all four fresh route checks showed the teacher session was still active, with the original role restrictions. After the blocks were removed, normal logout returned `200` and all four recovery checks passed. The demo login key remained in storage. |
| E08A–E08C · Normal logout after the correction | Teacher AAL1, Administrator AAL2 and Administrator AAL1 from the MFA screen each passed normal logout and fresh protected-route checks. |
| E09A · Browser fallback after the correction | The local request failed under the test rule. Browser fallback and fresh signed-out protected-route checks passed. |
| E09B · Staff dual failure and retry after the correction | The teacher saw the error message, retained the expected authorization, and successfully retried after the block rules were removed. Fresh route checks passed. |
| E09C · MFA dual failure and retry after the correction | Dual failure preserved the MFA requirement. Retry succeeded and the fresh route checks passed. |
| E10 · Demo enrolment API isolation | All four session baselines passed. GET and POST each returned `403` with the expected disabled error and `Cache-Control: no-store` when signed out, as teacher AAL1, as administrator AAL1 and as administrator AAL2 (**8/8**). No successful enrolment operation was observed. [E10 operator probe](../../Classio-Next/tests/phase33/E10.md) |
| E11 · Native demo regression | All 11 administrator views rendered. Notice creation and persistence, Class 4A admissions and enrolment, pupil directory and teacher register integration, enrolment notification, role switching, independent teacher login and attendance persistence, and parent login and homework persistence passed. The notice and pupil survived demo logout and login. Supabase mode was restored and the SCHOOL PORTAL page was confirmed. [E11 operator results](../../Classio-Next/tests/phase33/E11.md#recorded-operator-results) |
| Final restored-mode staff smoke · manual confirmation | Operator reported **7/7** passed. Individual HTTP responses and browser captures were not supplied for this smoke run. |
| Final fixture cleanup · operator-run SQL checks | All three pre-cleanup checks passed. The guarded delete succeeded. The operator reported that an independent post-cleanup query returned zero for the temporary UUID and the live comparison confirmed the earlier primary assignment was preserved. |

For E08 and E09, the operator reported that JavaScript-visible Auth cookies were absent after successful logout, synthetic demo login storage remained present, and all DevTools block rules were removed. Some individual HTTP status codes and `Set-Cookie` expiry headers were not captured. The functional evidence does not verify every response status, prove removal of HttpOnly cookies, or prove revocation of previously issued tokens.

For E10, response headers showed no demo cookie issuance for the signed-out, administrator AAL1 and administrator AAL2 sessions. The teacher response headers were partially cropped, so independent confirmation of no demo cookie issuance for that session is incomplete.

For E11, theme and supplementary navigation checks remain unconfirmed. The retained Network log covers part of the run and showed zero live Supabase requests, zero live logout POSTs, zero enrolment POSTs and 11 enrolment GETs returning the expected `404`. The repeated native GET responses are a non-blocking local-only demo limitation.

Stage D restored Sunrise, both development staff records and both profiles to active. The operator later removed the temporary non-primary Class 4A assignment. Local inspection of the supplied post-cleanup discovery JSON and refreshed manifest independently verified the missing UUID, zero development-teacher assignments, the retained Oakridge primary assignment and invitation, and active schools, staff and profiles. The discovery and live comparison scopes were reconciled. The manifest is valid, ignored and untracked. [Fixture evidence and scope](phase33-closeout.md#temporary-and-existing-fixtures)

## Logout correction

The live staff and MFA screens now share one logout flow. It confirms the server's successful JSON response, then navigates to login with a fresh document. If the server call fails or cannot be confirmed, it checks the browser SDK result. On dual failure the current screen displays an accessible retry message and enables the button. SDK logout scope remains unchanged. The code does not remove demo storage records. [Shared logout action](../../Classio-Next/lib/auth/client-logout.ts) · [Browser integration](../../Classio-Next/lib/auth/useStaffLogout.ts)

## Known limitations and release gates

- **Session semantics and recovery.** The correction preserves the existing global SDK logout scope. The observed fresh-route probes tested protected access in the signed-out browser. Independent concurrent sessions and the lifetime of previously issued tokens remain separate checks. Lost-factor recovery and concurrent first-time MFA enrollment also remain separate.
- **Policy gates.** Family notes, teacher contact minimization, family suspension, historical authorization, child-link revocation and device scopes require the follow-up decisions in the [mobile contract](mobile-roadmap.md). School data and family launch depend on those boundaries being resolved.
- **Live surface.** The accepted snapshot has a verified staff shell and browser-local demo workflows. Newer remote commits introduce operational and family-facing changes outside this validation. Preserve the existing web dashboards and workflows when reconciling and integrating those changes.
- **Harness portability.** Discovery, lifecycle SQL, Stage D and T08 contain explicit synthetic IDs and test account selectors for this project's validated checkpoint. They contain no passwords or session material. Review the IDs and local manifest on another development project before running a mutation. The live harness requires an independently pinned hosted origin, verified actor and an interactive terminal.
- **Release build and migration history.** The prior Webpack production build is accepted for this development milestone. The Windows Turbopack CSS worker failure remains unresolved. Release requires team CI production build validation. The original migrations are unchanged. Reconcile the actual target ledger, including the new remote SQL files, before any future apply. [Closeout handover](phase33-closeout.md)

## Pre-staging review

The final review covered 15 candidate files against local `8a22604`, including complete untracked files. Credential checks covered private keys, credential-bearing URLs, Auth-cookie and JWT forms, provider key formats and literal credential assignments. Matches identified during review were placeholders and mock session fixtures. Synthetic account selectors and fixture UUIDs are intentional. Local environment files, private manifests and generated artifacts are outside the proposed commit. The Git index remained empty.

Both `Classio-Next/.env.local` and `Classio-Next/tests/phase33/.env.fixtures.json` are Git-ignored. Share case labels, HTTP status, SQLSTATE and fixture counts. Keep request Cookie headers, HAR captures, raw tokens, authenticator codes and private fixture data out of Git and shared screenshots.
