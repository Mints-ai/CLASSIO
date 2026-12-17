# Phase 8 — communication, learning, and family onboarding

The team reported applying the two migrations to `classio-dev` on
3 December 2026 after explicit approval and a successful rollback-only trial.
Comprehensive real-role and managed Storage API tests remain pending.

The live-mode workflows use the same school-scoped Supabase authorization
foundation as phases 5–7. Demo/local-storage messaging remains separate.

- MFA school administrators issue one-time, 48-hour email invitations; the
  database stores only the SHA-256 hash. The pre-authentication check verifies
  the token and invited email and returns a boolean, never family details.
  The existing redemption RPC atomically activates the family and its first
  verified pupil link. Additional links require explicit school verification.
  The app does not send invitations automatically or create real family records
  during deployment. Email OTP delivery, approved redirect allowlist, and an
  owner-reviewed signup restriction/Auth hook must be configured and tested
  before an actual school pilot.
- Parent–teacher messaging on explicitly opened conversations. Families can
  contact active teachers assigned to their verified child's current class;
  teachers can open conversations with verified families of assigned pupils.
  Only current participants can read or send; admin MFA does not confer access
  to private conversations. Revoked relationships immediately lose DB access.
  Migration `202612170001` applies assignment checks to existing family-opened
  threads and adds recipient acknowledgements. See the Next.js README for
  the independent learning and messaging opt-ins.
- Teacher drafts for homework, materials, lesson recaps, activities, events
  and notices. School admins approve or request revisions; families see only
  approved posts matching their current enrollment. Parents can mark homework
  complete and respond to events.
- Private PDF/MP4/WebM storage (25 MB per file, up to ten attachments per post).
  Exact registered object paths, no public bucket, authorization on each
  download, no public/signed URLs. Pending uploads block publication. The
  application has no file-content malware scanner; add scanning and retention
  requirements before a school pilot.
- TypeScript check and production Next.js build passed. Existing auth/academic
  suite: 20 passing tests. Isolated PostgreSQL tests cover lifecycle, messaging,
  publishing, invitation redemption, revoked/cross-school access denial and
  storage RLS with a provider-schema fixture. Managed Storage API and real-role
  browser tests have not yet been run.

The two canonical migration files are
`202612030004_family_communications_learning.sql` and
`202612030005_private_learning_storage.sql` in `supabase/migrations`.
They are byte-identical copies of the previously committed candidate drafts,
which are retained as historical validation artifacts, not additional migrations.
Both were applied together in one transaction through the Supabase SQL Editor
on 3 December 2026. Verification returned five new RLS-enabled tables, no
anonymous SELECT privilege on any of them, three storage.objects policies, and
a private classio-learning bucket (25 MiB, PDF/MP4/WebM). The attachment table
has no direct client policy; access is via scoped RPCs. Only the boolean
invitation check is callable anonymously among the inspected invitation/learning
RPCs. The migration ledger is not reconciled; do not re-run applied scripts.
Coordinate the history reconciliation with the owner before using CLI migration
push. No real pupils, invitations, posts, messages or files were created during
this migration. Vercel hosting remains deferred.

## Development integration acceptance

The open integration on `feature/family-backend-integration` combines the
accepted local merge `1a62701` with pinned Phase 8 commit `48227c6`.
**Accepted for the development milestone on 4 December 2026.** The two
Phase 8 migrations are staged exactly as received. Production release
requires the checks below. [Final validation and evidence limits](validation.md#phase-8-development-acceptance-for-48227c6)

The staff shell retains the academic and operational views and adds the
role-specific Messages, Learning & Notices and Families workspaces. The
existing staff logout path retains its pending state, fallback, accessible
error and retry. The 15-second teacher workspace refresh and the 10-second
teacher messaging poll pause during sign-out and resume after failure.
Family messaging remains independent of staff sign-out state.

The combined offline application tests passed 33/33, including polling
suppression and recovery. TypeScript, whitespace and conflict-marker checks
and the Webpack build with inert loopback backend settings passed. The operator
reported 41/41 hosted catalog matches and the targeted staff and demo browser
results. SQL suites 08 and 09 and full real-role and Storage workflows remain
unverified for this integration.

## Remaining verification and release requirements

1. Capture the supplementary route denials, final profile-menu controls,
   administrator same-origin Families isolation, and browser polling behavior
   through a prolonged pending logout. The current browser run confirmed dual
   failure without redirect, poll recovery and successful logout. Family
   sign-out and the invitation page's account switch still ignore the SDK's
   returned error. Correct and validate both before family rollout.
2. With approved test identities, check invitation issue and reissue,
   recipient binding, expiry, revocation, and one-time redemption. Exercise
   both email link and code paths. Verify the callback allowlist, hosted
   signup restrictions and the Auth hook. The browser's invitation precheck
   precedes an Auth request that permits user creation, so account creation
   also needs provider-side enforcement. Keep invitation codes private.
3. Verify messaging with actual teacher and family sessions. Check recipient
   identity, child switching, retry deduplication, cross-school and unrelated
   participant denial, administrator denial, and revocation on the next fresh
   read and send. Check that stale records disappear from open views.
4. Exercise draft, submission, revision and approval with assigned teachers
   and AAL2 administrators. Confirm families only receive approved records
   for a verified child, including homework and event response boundaries.
5. Validate register, upload, finalize, download and removal through the
   managed Storage API. Verify denied anonymous, cross-school, unrelated-child
   and revoked access, the 25 MiB PDF/MP4/WebM limits, and recovery from a
   pending upload. File-content scanning and retention are pilot prerequisites.
6. Correct and retest demo reset persistence and teacher identity/conversation
   mapping separately. The existing demo is the visual and functional
   reference. Preserve its layouts, Bento containers, dashboards, navigation,
   calendars, forms, modals, themes, typography and responsive behavior.
   Complete demo-to-live parity before release. [Parity checklist](phase33-closeout.md#subsequent-live-validation-and-visual-parity)
7. Reconcile the hosted migration ledger with the accepted schema before any
   migration command. Run SQL suites 08 and 09 in an isolated environment and
   require a successful production build in team CI before release.

UI parity review, synthetic-fixture and authorization test design, and team CI
build verification can proceed in parallel. Keep hosted lifecycle and Storage
tests gated on approved fixtures and an approved target.
