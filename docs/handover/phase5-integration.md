# Phase 5 first integration checkpoint (3 December 2026)

Working locally on the approved family-backend-integration baseline.

## Added
- Admin-only live application list, create/review, offer and atomic enrolment.
- Assigned class teacher receives a persistent notification upon a real active enrolment.
- The active pupil roster is already derived from the current academic year.
- Today's attendance is persisted through an authenticated RPC with school/class checks.
- Teacher alerts contain pupil name, class, roll number and timestamp; private admission
  guardian details remain administrator-only until contact policies are agreed.
- The app reports a missing migration rather than substituting demo data.

## Shared development migration procedure
1. Owner (Abinand) confirms the intended Supabase development project, and checks the
   first three migration versions and schema are present. Take the approved recovery
   checkpoint before applying changes.
2. Review and apply only `202612030001_admissions_notifications_attendance.sql` using
   the team's normal migration process. If using SQL Editor, reconcile the migration
   ledger with the applied SQL. Do not run the development seed in the existing project.
3. Verify the new tables and functions. Use a disposable, explicitly approved
   synthetic pupil and current test staff accounts to exercise live application,
   enrolment, notification and attendance. Admin needs AAL2.
4. Run `05_admissions_notifications_attendance.sql` only against an isolated
   seeded database. No synthetic insert was made in the hosted development project.

## Validation
- All four migrations applied in an isolated PGlite PostgreSQL environment.
- Verified atomic admission, idempotent enrolment, assigned teacher-only notification
  reads/mark-read, attendance, cross-class and cross-school denial and AAL1 admin denial.
- Application build/type checking and existing auth/academics tests run locally.
- On 3 December 2026, the migration was applied manually through the SQL Editor
  to the authorized shared `classio-dev` project (`dinylquxvuusxlspkhyk`).
  Existing core and family tables and both staff authorization helpers were
  present. A rollback-only DDL trial succeeded before the permanent commit.
- Post-commit catalog verification: all three new tables exist with RLS enabled;
  admissions has three policies, notifications and attendance each have one.
  Anonymous SELECT is denied on all three; the enrollment notification trigger
  exists. The migration changes schema only, not existing pupil records.
- The SQL Editor saved the applied migration as a private snippet; the standard
  `supabase_migrations.schema_migrations` ledger did not exist at preflight.
  The team must reconcile migration history before using CLI migration pushes;
  do not re-run the already-applied non-idempotent migration.
- No hosted synthetic enrolment or live MFA administrator functional test has
  yet been performed. A separate backup recovery checkpoint was not verified.
- Other modules (family login/links, timetable, teacher materials, messages, fee ledger,
  transport, reports, and activities) still need their own reviewed contracts.
