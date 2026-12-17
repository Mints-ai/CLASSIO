# Staging, Recovery & Shared School Scenarios Worksheet

Use this worksheet to record staging verification, database/migration reconciliation, recovery rehearsals, and cross-workstream scenario results.

---

## 1. Migration & Schema Comparison (Page 7)

| Version | Migration File | Hosted Ledger Status | Notes |
| :--- | :--- | :--- | :--- |
| `202612020001` | `202612020001_core_schools_staff_academics.sql` | Pending ledger check | Core schools, profiles, staff, years, classes, students |
| `202612020002` | `202612020002_families_guardians_links_invitations.sql` | Pending ledger check | Families, guardians, verified links, invitations, devices |
| `202612020003` | `202612020003_invitation_redemption_and_device_rpcs.sql` | Pending ledger check | Invitation redemption & lifecycle RPCs |
| `202612030001` | `202612030001_admissions_notifications_attendance.sql` | Pending ledger check | Admissions, enrolment notifications, daily attendance |
| `202612030002` | `202612030002_timetable_family_reads.sql` | Pending ledger check | Timetable, GiST exclusion, family projections |
| `202612030003` | `202612030003_fees_transport_assessments.sql` | Pending ledger check | Fees, transport, assessments, family projections |
| `202612030004` | `202612030004_family_communications_learning.sql` | Pending ledger check | Invitations, family conversations, learning approval |
| `202612030005` | `202612030005_private_learning_storage.sql` | Pending ledger check | Private `classio-learning` bucket & attachment guards |
| `202612080001` | `202612080001_guardian_privacy_and_auth_hardening.sql` | Applied on `classio-dev` | Suspended-family guard + AAL2 `student_guardian_links.notes` RPC |
| `202612090001` | `202612090001_staff_provisioning_and_assignments.sql` | Applied on `classio-dev` | Staff invite provisioning & assignments |
| `202612090002` | `202612090002_transfers_rollover_and_history.sql` | Applied on `classio-dev` | Transfers, rollover, and history |
| `202612090003` | `202612090003_pilot_invites_register_recaps.sql` | Applied on `classio-dev` | Pilot invites, register drafts/versions, recaps |
| `202612090004` | `202612090004_pilot_hardening_and_boundaries.sql` | Applied on `classio-dev` | Pilot hardening & boundaries |
| `202612100001` | `202612100001_learning_storage_hardening.sql` | Pending hosted check | Metadata MIME/size validation & stale pending cleanup |
| `202612150001` | `202612150001_staff_offboarding_authorization.sql` | Pending hosted check | Staff offboarding authorization & session invalidation |
| `202612150002` | `202612150002_staff_invitation_activation.sql` | Pending hosted check | Staff invitation token & activation lifecycle |
| `202612150003` | `202612150003_staff_password_recovery.sql` | Pending hosted check | Staff password recovery & audit controls |
| `202612170001` | `202612170001_assigned_teacher_message_receipts.sql` | Pending hosted check | Assigned teacher contacts and recipient acknowledgements |

SQL Verification Suites: `supabase/tests/01` through `18` (`18_learning_storage_hardening_test.sql`).

---

## 2. Staging & Recovery Rehearsal Checklist (Page 7)

- [ ] **Staff-only environment:** Active teacher sees assigned class; `/student` and demo routes remain isolated.
- [ ] **Email delivery:** Custom SMTP configured; test staff invite, family invite, password recovery, and MFA challenge.
- [ ] **Deactivated staff access removal:** Disable staff record; verify both active session and fresh login lose school/file access.
- [ ] **DB + Storage backup & restore:** Restore synthetic records and `classio-learning` objects to an isolated target; compare row counts, object paths, and elapsed recovery time.

---

## 3. Shared School Scenarios & Review Log (Page 8)

Synthetic baseline: **School A** (Admin, 2 Teachers, Family linked to Anaya in 4A & Rohan in 2A) and **School B** (separate teacher/class).

| Scenario | Expected Outcome | Role / Width | Status | Commit / Notes |
| :--- | :--- | :--- | :--- | :--- |
| **A place in Class 2A** | Admin sees 1 confirmed enrolment; assigned teacher gets alert; School B unchanged | Admin & Teacher (`1440 px`) | Hosted check pending | |
| **Attendance at home** | Teacher saves mark for India school date; parent sees same status for Anaya; Rohan unchanged | Teacher & Parent (`390 px`) | Hosted check pending | |
| **A teacher moves class** | Reassigned teacher loses old class roster on next request; family link stays active | Admin & Teacher (`768 px`) | Hosted check pending | |
| **A notice with a file** | Intended family opens approved notice & file; unrelated/revoked family denied | Teacher, Admin, Parent (`1440 px`) | Hosted check pending | |
