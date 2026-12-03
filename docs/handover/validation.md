# Security validation checkpoint

**Interim handover from 3 December 2026.** Phase 3.3 has passed the live access checks listed below. Normal logout, logout failure handling and final demo regression are pending. The handover does not close Phase 3.

## Automated checks run for this handover

From `Classio-Next`:

```powershell
node --import ./tests/register-loader.mjs --test tests/phase3-auth.test.mjs tests/phase33/live-auth.test.mjs tests/phase33/stage-d.test.mjs
npm.cmd run typecheck -- --incremental false
```

**20/20 tests passed** (15 Phase 3 authentication tests and five Phase 3.3 harness tests). TypeScript type checking passed. The suites use injected clients and mock responses. The checked-in SQL tests under [supabase/tests](../../supabase/tests) were reviewed as reference and were not executed for this handover. The previous initial demo regression was reported as **10/10**. No post-correction demo pass is claimed here.

## Live validation already reported

These results were reported by the operator or verified against supplied console and Network evidence. No live sessions or database writes ran as part of the handover work.

| Check | Actual result |
| --- | --- |
| Initial staff browser checks | Administrator 8/8 and teacher 9/9 passed. |
| Stage C · Direct Supabase authorization | Administrator AAL2 33/33, administrator AAL1 12/12, teacher 42 passed and one inconclusive. The family-device test lacked a fixture. Zero authorization failures were reported. |
| Stage D · Lifecycle | **198/198 Data API assertions** and **18/18 browser assertions**. Covered disabling either staff row, disabling either profile and suspending Sunrise for both roles. The same authenticated session lost operational access and recovered after restoring the original state. Permitted metadata matched the documented policy. |
| T08 · Family status RPC | Three unauthorized operations returned `403 / 42501`. The own-school AAL2 lifecycle guard returned `500 / P0005` and passed after the harness expectation was corrected. Both disposable families stayed pending and unbound. Cleanup completed and the independent query returned zero rows. |
| E01–E04 · Demo API matrix | All 20 method/session combinations returned `403` with the expected disabled response and `Cache-Control: no-store`. No response issued `classio_demo`. Sessions tested were signed out, teacher AAL1, admin AAL1 and admin AAL2. |
| E05 · Existing demo browser data | All ten assertions passed, five per staff role. Synthetic browser state survived reload without rendering in either staff workspace. The student route showed the unavailable screen. Both profiles independently showed zero demo API requests in DevTools Network. |

Stage D restored Sunrise to active, both staff rows to active and both profiles to active. The **temporary non-primary Class 4A assignment is still active** in `classio-dev`, with ID `2f6c0722-667d-41c4-9f77-21572dc74026`. Preserve it through the remaining checkpoint. Cleanup and fixture manifest refresh belong to the owner-approved closeout.

## Pending browser sequence

1. **E06 normal logout.** Keep the E05 synthetic demo markers in the disposable administrator and teacher profiles. Use the workspace **Sign out** action. Record the status from `POST /api/auth/logout`. Make fresh same-origin requests to `/`, `/teacher`, `/management` and `/student`. Each should redirect to login without a verified staff shell or synthetic marker. This tests whether existing demo state can reopen a workspace after live sign-out.
2. **Failure paths.** With disposable sessions, test a server failure followed by successful client fallback, then failure of both attempts. Validate resulting access with a fresh protected request and check whether the UI truthfully reports the outcome. Report the observed behavior before approving any patch.
3. **Post-patch regression.** If a logout change is approved, retest successful logout and both failure paths, rerun the offline tests and type check, then check demo login, role switching and sign-out plus a representative workflow in each demo dashboard. Record the results separately from the earlier 10/10 demo run.
4. **Closeout.** Review results and outstanding policy gates, then handle the temporary Class 4A assignment and local fixture manifest under the owner's approval. Record acceptance separately from the interim Git handoff.

## Known limitations and release gates

- **Logout failure visibility.** The live staff shell and MFA page currently await the endpoint and browser sign-out, then redirect regardless of their outcomes. The client does not inspect the endpoint response status or the SDK's returned error. The server handler already returns `503` on failure. The case of both attempts failing is a source-confirmed UI control-flow issue, with the live outcome still pending. [Staff shell](../../Classio-Next/app/components/shared/LiveStaffShell.tsx#L47) · [MFA client](../../Classio-Next/app/mfa/mfa-client.tsx#L115)
- **Session semantics and recovery.** Define per-device versus broader session logout, expected token invalidation timing, authorized lost-factor recovery and a cross-tab enrollment policy. Verified factor challenge works for the development administrator. Concurrent first-time enrollment is a separate case.
- **Policy gates.** Family notes, teacher contact minimization, family suspension, historical authorization, child-link revocation and device scopes require the follow-up decisions in the [mobile contract](mobile-roadmap.md). School data and family launch depend on those boundaries being resolved.
- **Live surface.** The authenticated shell has no operational data. Its shared profile menu still renders a Reset demo control with a no-op handler in live mode. The operational prototype views remain in demo mode.
- **Harness portability.** Discovery, lifecycle SQL, Stage D and T08 contain explicit synthetic IDs and test account selectors for this project's validated checkpoint. They contain no passwords or session material. Review the IDs and local manifest on another development project before running a mutation. The live harness requires an independently pinned hosted origin, verified actor and an interactive terminal.

## Pre-staging review

The review covered content in 12 modified tracked files and 32 untracked candidate files before this documentation was added. Candidate patterns included private keys, hosted credential strings, credential-bearing URLs, Auth-cookie/JWT forms, provider key formats and literal password or token assignments. The matching source lines were an accessibility label and a mock-session fixture. No live credentials were identified in the candidate files. This was a scoped content review, not a scan of Git history, ignored files or browser data.

The tracked patch adds explicit auth modes, route guards, login changes, Supabase dependencies and a root build-output ignore. The lockfile additions resolve through the npm registry and the existing dependency entries were preserved. The untracked source and tests implement the corresponding staff auth and security validation. No unrelated operational-dashboard diff or migration diff was identified. Test account selectors and synthetic fixture UUIDs are intentional development references. Older documentation describing default demo mode or the invitation hash argument should be read alongside this handover.

Both `Classio-Next/.env.local` and `Classio-Next/tests/phase33/.env.fixtures.json` are Git-ignored. Share case labels, HTTP status, SQLSTATE and fixture counts. Keep request Cookie headers, HAR captures, raw tokens, authenticator codes and private fixture data out of Git and shared screenshots.
