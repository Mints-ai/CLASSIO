# Phase 3.3 foundation closeout

**Accepted for the Phase 3.3 development milestone on 3 December 2026.** The verification target is the native Next.js web app on local `feature/family-backend-integration` at `8a22604` plus the reviewed logout patch. The interim handover is `ff93778`. `classio-dev` is the owner's personal Supabase development and testing environment with synthetic data. Team projects and production require separately approved configuration, data and credentials.

## Controlled integration acceptance

The local foundation commit is `a3fc334`. The single merge incorporates `origin/main` at `f81acf0`, which contains `origin/feature/family-backend-integration` at `6e48d64`, and remains open for review. The team work includes browser-local parent/teacher messaging and live academic, admissions, attendance, timetable, fees, transport, assessment and family-facing changes.

The combined staff shell retains the incoming views, notifications and refreshes, and uses the accepted staff logout flow. It pauses periodic teacher refreshes during sign-out, blocks refresh callbacks while the request is pending, and resumes after failure. Live staff workspaces omit Reset demo. Both the three original migrations and the three incoming migrations are preserved. Team handover notes report the new migrations were applied manually to `classio-dev` outside the standard ledger. Reconcile the target ledger and schema before any migration command. This integration did not run database commands.

**Accepted for development on 4 December 2026.** The operator confirmed hosted catalog and fixture preservation checks, live staff AAL1/AAL2 workspace and logout checks, and core demo messaging and live/demo isolation. The local combined code passed 32 offline tests, TypeScript, whitespace checks and a Webpack production build. The open merge still requires a separate commit decision. [Acceptance evidence and limitations](validation.md#combined-integration-acceptance-for-f81acf0)

## Combined live validation

The combined run observed teacher refresh recovery after logout failure. In-flight polling suppression is covered by the automated test. Intermediate MFA challenge behavior, supplementary route restrictions, and other uncaptured route and request evidence remain unverified for this run. Demo reset persistence and teacher identity mapping are known defects with investigated causes. Defer corrections until the latest Phase 8 work is reviewed.

## Subsequent live validation and visual parity

1. With approved synthetic fixtures, verify admissions through enrolment, teacher notification read state and attendance. Verify timetable conflicts, manual fees, transport and progress with positive controls and cross-school and unassigned denials.
2. Validate existing-family email sign-in, inactive or unlinked account denial, and cross-child and cross-school denial. Recheck revoked access with fresh requests. The family dashboard redirects after the SDK sign-out call without checking its returned error. Address that separately before family rollout.
3. Use the existing demo UI as the live integration reference. Preserve layouts, Bento containers, dashboards, navigation, calendars, forms, modals, typography, spacing, responsive behavior and themes wherever applicable. Compare the live family shell, staff workspace panels, calendars and timetable, form and modal interactions, and loading, empty and error states at desktop and mobile widths in light and dark themes. Record outstanding differences and reuse the demo layouts and interactions where the workflow matches. Backend integration should avoid unrelated redesign.
4. Use an isolated database for the SQL suites and a separately reviewed test plan for hosted operations. The operator found no hosted migration ledger. Product release still requires reconciliation, team CI production build validation and the [security gates](mobile-roadmap.md).

### Fetched Phase 8 work

The 4 December fetch moved `origin/main` to `48227c6`. It contains 16 commits beyond `f81acf0`. The remote feature ref remains `6e48d64`. These commits are outside the accepted merge. They add live verified-family onboarding and invitations, scoped parent–teacher messaging, approved learning and notices, private learning attachment storage, tests and two canonical migrations.

A read-only merge preview found one overlapping render block in `LiveStaffShell.tsx`. A later integration should retain the role-specific Phase 8 workspaces and keep the accepted guarded refresh callbacks and staff logout path. The fetched changes do not touch the demo message persistence files, so the two known demo defects remain separate. Before accepting Phase 8, verify invitation email and redirect behavior, actual-role messaging and child scoping, learning approval and access revocation, and managed Storage API restrictions. The remote handover reports manual application of the two new migrations. Verify hosted history separately before any migration command.

## Minimal live smoke after restoration

1. Open [the local school portal](http://localhost:3000/login) in a fresh disposable browser profile. Confirm **SCHOOL PORTAL**. Open `/management` while signed out and confirm it redirects to login.
2. Privately sign in with the existing development teacher. Confirm **Verified Live Session**, Sunrise, **Teacher** and **AAL1** at `/teacher`. Open `/management` in a fresh navigation and confirm the teacher cannot enter the administrator workspace. Use **Sign out**, confirm the logout POST returned `200`, then revisit `/teacher` and confirm login is required.
3. In a separate fresh profile, privately sign in with the existing development administrator. Before TOTP, open `/management` and confirm it requires MFA. Complete the existing TOTP challenge and confirm Sunrise, **School Administrator** and **AAL2** at `/management`. Sign out, verify the logout POST returned `200`, and revisit `/management` to confirm login is required.
4. Record role, assurance level, final route and logout HTTP status. Keep session material, credentials and MFA codes private. Use read-only workspace views.

The operator confirmed Supabase mode was restored and the final authenticated smoke passed **7/7**. The aggregate is a manual confirmation. Individual command output, browser captures and HTTP responses were not supplied for this final smoke.

## Temporary and existing fixtures

| Fixture | Checkpoint disposition |
| --- | --- |
| Phase 3.3 non-primary Sunrise Class 4A assignment | Operator confirmed all three pre-cleanup checks passed and the guarded delete succeeded. A separate post-cleanup query returned zero for the temporary UUID. The live assignment comparison confirmed the earlier primary assignment was preserved. |
| Two T08 pending synthetic families | Operator confirmed pending, unbound and subsequently removed. The local manifest contains neither UUID. |
| Stage D test statuses | Operator confirmed restoration. Post-cleanup discovery reports both schools and all four staff records and profiles active. |
| School, Auth staff, profiles, classes, students, enrollments, families and pending invitation | Existing development data used for controls. Preserve these and all other assignments. The local manifest contains one invitation and zero devices. Device authorization remains untested in the live matrix. |
| E05 and E11 browser fixtures | E05 synthetic storage in existing staff testing profiles remains outside cleanup. E11 used disposable Guest data. Neither set requires a database mutation. |

The cleanup comparison covered the temporary UUID, Sunrise Class 4A and the Sunrise development teacher. Discovery includes assignments for four selected staff records across both schools. It retains the Oakridge primary assignment and shows zero assignments for the development teacher. The live comparison is the evidence for the preserved primary row in the Sunrise cleanup scope, including any holder outside discovery. Local inspection verified that the refreshed manifest preserves the supplied JSON and existing invitation and remains ignored and untracked.

## Archived cleanup procedure

The operator completed this procedure. The guarded SQL and discovery steps remain here for audit and future fixture-specific reference.

1. In the verified **classio-dev** SQL Editor, run only the three pre-cleanup SELECTs. Compare the target assignment UUID, year, Class 4A, development teacher and `is_primary = false`. Both staff and profiles and the school should be active. The T08 query should return zero rows. Keep the preflight assignment result for comparison. Stop if evidence differs. [Guarded SQL](../../Classio-Next/tests/phase33/closeout-assignment.sql)
2. After explicit approval, copy **BEGIN through COMMIT** from the same file into a separate query tab, excluding the surrounding comment markers. A missing or changed target aborts the transaction. After commit, independently verify the exact UUID count is zero and repeat the preflight SELECTs. Compare the results to confirm all other assignment rows are unchanged and original statuses remain active.
3. Run the read-only [discovery query](../../Classio-Next/tests/phase33/discover-fixtures.sql) in the same project. Replace the ignored `Classio-Next/tests/phase33/.env.fixtures.json` with the JSON object from the single `phase33_fixtures` result cell. Copy the object itself. Check that the removed UUID is absent, the development teacher's assignment set matches its baseline, and the known invitation remains. Keep the file local. The earlier teacher assigned-access result remains historical evidence. That positive control needs an assigned fixture for future reruns.

## Production build verification

The default `npm.cmd run build` failed when Turbopack started its CSS worker on this Windows host, including on a retry outside the sandbox. `npm.cmd run build -- --webpack` passed compilation, TypeScript, page generation and build tracing in Supabase mode with inert loopback backend settings. Webpack is accepted for this development milestone. Before product release, team CI must run a successful production build with the chosen release bundler and deployment configuration. The Windows Turbopack failure remains unresolved.

## Foundation handover checklist

- [x] Web staff authentication, administrator TOTP/AAL2 enforcement, demo isolation and logout failure handling implemented. Stage C/D, T08 and E01–E11 evidence recorded with coverage limitations. [Validation](validation.md)
- [x] Repository migration chain reviewed from the core school/staff/academic schema through family links and invitation/device RPCs. The three migration files match the prior reviewed baseline. The hosted migration ledger still needs reconciliation against the repository for each new target. [Database contract](database.md) · [Migration workflow](team-workflow.md)
- [x] Operator confirmed the restored-mode smoke 7/7, approved fixture cleanup, independent zero-row verification and preservation of the earlier primary assignment. The ignored manifest was refreshed and verified locally.
- [x] Reran 27 offline tests, TypeScript and Git whitespace checks. Reviewed the exact candidate set for credentials and private or generated files. Accepted the previously verified Webpack build for this milestone. [Validation](validation.md)
- [x] Recorded acceptance of the `f81acf0` development checkpoint, including the hosted catalog and fixture checks, the staff and demo browser results, and evidence limits.
- [ ] Finalize the open merge separately. Confirm the target migration ledger before any future migration apply and require a successful team CI production build before release.
- [ ] Complete the remaining live and visual parity validation. Existing-family email sign-in is present in this checkpoint. Invitation issuance and activation appear in the fetched Phase 8 work and require separate integration and verification. Preserve existing dashboards and workflows. [Roadmap and policy gates](mobile-roadmap.md)
- [ ] Parallel work can cover dashboard regression and UI against mock contracts, isolated test and CI tooling, and mobile contract/prototype work with synthetic data. Live integration depends on agreed schema, RLS and RPC contracts. Production readiness includes MFA recovery, concurrent enrollment and session revocation. Family rollout also needs guardian-contact privacy, historical authorization, child revocation and a live device fixture.

## Historical foundation commit contents

These 15 paths were committed in `a3fc334`. The open merge has a separate staged review. Keep local environment files, manifests, browser captures and build output outside Git.

```text
Classio-Next/app/components/shared/BentoShell.tsx
Classio-Next/app/components/shared/LiveStaffShell.tsx
Classio-Next/app/mfa/mfa-client.tsx
Classio-Next/lib/auth/client-logout.ts
Classio-Next/lib/auth/useStaffLogout.ts
Classio-Next/tests/phase33/client-logout.test.mjs
Classio-Next/tests/phase33/E10.md
Classio-Next/tests/phase33/E11.md
Classio-Next/tests/phase33/closeout-assignment.sql
docs/handover/README.md
docs/handover/mobile-roadmap.md
docs/handover/phase33-closeout.md
docs/handover/security.md
docs/handover/team-workflow.md
docs/handover/validation.md
```

Proposed commit message after verification and owner approval.

```text
fix(auth): complete Phase 3.3 logout validation and foundation handover
```
