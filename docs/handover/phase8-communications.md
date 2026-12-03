# Phase 8 — communication, learning, and family onboarding

Status: applied successfully to classio-dev on 3 December 2026 after
explicit approval and a successful rollback-only trial. Actual authenticated-role
and managed Storage API tests remain pending.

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
  contact active teachers in the same school about their verified current child;
  teachers can open conversations with verified families of assigned pupils.
  Only current participants can read or send; admin MFA does not confer access
  to private conversations. Revoked relationships immediately lose DB access.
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
