# Phase 7 fee, transport and assessment integration

Applied on 3 December 2026 to classio-dev after successful rollback-only trial,
using the SQL Editor. The exact scripts are kept in the versioned migration
directory. All six phase 7 tables have RLS and deny anonymous SELECT. Across
phases 5–7, 10 operational tables, 16 authenticated application RPCs (zero
anonymous EXECUTE), 3 exclusion constraints and 1 enrollment trigger were checked.

- Fee charges and append-only payment records in paise, with balance check,
  idempotent payment requests, serialized charge updates and admin MFA.
- Transport routes, class-pupil assignments, driver contacts, daily boarding.
- Assessments with bounded scores; class-grouped live reports and same-subject
  progress differences. Admin and assigned teachers can record marks.
- Families read minimum necessary current-child projections, including the
  assigned driver's phone. No direct access to school-wide fee or route tables.
- Existing verified family accounts use email sign-in links. New family
  provisioning and invitation redemption UI is not included in this checkpoint.

All changes were validated in a synthetic PGlite database; no synthetic records
were inserted into the shared project. SQL Editor execution did not populate the
standard Supabase migration ledger. Do not rerun the migrations; reconcile the
history with the owner first. Backups were not separately verified. The local
Next.js screens use the public Supabase configuration and existing user sessions,
never a service-role key. Real MFA admin, teacher and family browser testing
remains required before a school pilot.

Pending: hosted deployment (user requested to defer Vercel), secure live
messaging, learning material/storage, homework, notices/activities, invitation
provisioning, school pilot validation, reconciliation of migration history.
