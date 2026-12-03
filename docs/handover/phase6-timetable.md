# Phase 6 timetable and family integration

The next workflow is weekly timetable management for school administrators,
assigned teachers and verified families. The migration was applied manually on classio-dev on 3 December 2026.

- Uses the existing school, current academic year, class and teacher assignment
  identifiers rather than hard-coded demo IDs.
- Each period has day, start/end minutes in school-local time, subject, title,
  optional room and description.
- PostgreSQL GiST exclusion constraints reject overlapping class, teacher and
  normalized nonempty room bookings, including concurrent requests.
- Only MFA-authorized administrators can write via the audited role-checking RPC
  contract. Optimistic timestamps reject stale edits. Teacher and verified
  current-child family reads use school-scoped RLS. No anonymous access.
- Assigned teachers must be active when a period is saved. Existing timetable
  references prevent deleting a teacher-class assignment until its periods
  are removed or reassigned; confirm this lifecycle choice with the team.
- Requires the standard PostgreSQL btree_gist extension. The extension was available and the migration passed the hosted rollback trial. Reconcile previous migration history before running CLI migration pushes.

## Validation

Applied the four existing migrations and synthetic seed in an isolated PGlite
database, then applied the timetable/family migration. Both existing
phase 5 tests and the checked-in phase 6 test passed. Tested class, teacher and
case-insensitive room overlaps, adjacent periods, stale updates, teacher write
denial, verified family access and cross-school read denial. Also smoke-tested
administrator MFA denial and assigned teacher visibility.

Hosted schema verified: RLS, no anon SELECT, three exclusion constraints.
Live staff and family timetable UI is wired locally. Full hosted user-session
functional testing remains outstanding. No timetable sample rows were inserted.
