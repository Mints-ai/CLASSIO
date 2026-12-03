# Phase 8 — communication, learning, and family onboarding

Status: locally implemented and tested; pending the approved hosted migrations
and actual authenticated-role and Storage API tests.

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

The migrations in drafts must be applied in sequence (communications before
learning storage), following a successful live rollback-only trial. Review any
other policies on storage.objects so existing permissive policies cannot widen
access. Do not re-run previously applied SQL migrations; coordinate migration
history reconciliation with the owner. Vercel hosting remains deferred.
