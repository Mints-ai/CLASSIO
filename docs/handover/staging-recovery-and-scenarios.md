# Staging, Recovery & Shared School Scenarios Worksheet

Use this worksheet to record staging verification, database/migration reconciliation, recovery rehearsals, and cross-workstream scenario results.

---

## 1. Migration & Schema Comparison (Page 7)

> **Ledger vs. catalog note:** The table below preserves historical object-presence checks recorded on `classio-dev`. **Object presence does not verify migration ledger history.** A read-only audit run via [hosted_audit_readonly.sql](../../supabase/checks/hosted_audit_readonly.sql) (see [Hosted schema audit guide](hosted-schema-audit.md)) must confirm both catalog shape and `supabase_migrations.schema_migrations` version records separately before any ledger repair or release sign-off.

| Version | Migration File | Catalog / Historical Status | Notes |
| :--- | :--- | :--- | :--- |
| `202612020001` | `202612020001_core_schools_staff_academics.sql` | Objects present on `classio-dev` | Core schools, profiles, staff, years, classes, students |
| `202612020002` | `202612020002_families_guardians_links_invitations.sql` | Objects present on `classio-dev` | Families, guardians, verified links, invitations, devices |
| `202612020003` | `202612020003_invitation_redemption_and_device_rpcs.sql` | Objects present on `classio-dev` | Invitation redemption & lifecycle RPCs |
| `202612030001` | `202612030001_admissions_notifications_attendance.sql` | Objects present on `classio-dev` | Admissions, enrolment notifications, daily attendance |
| `202612030002` | `202612030002_timetable_family_reads.sql` | Objects present on `classio-dev` | Timetable, GiST exclusion, family projections |
| `202612030003` | `202612030003_fees_transport_assessments.sql` | Objects present on `classio-dev` | Fees, transport, assessments, family projections |
| `202612030004` | `202612030004_family_communications_learning.sql` | Objects present on `classio-dev` | Invitations, family conversations, learning approval |
| `202612030005` | `202612030005_private_learning_storage.sql` | Objects present on `classio-dev` | Private `classio-learning` bucket (`public=false`, 25 MB) & 3 RLS policies verified |
| `202612080001` | `202612080001_guardian_privacy_and_auth_hardening.sql` | Verified on `classio-dev` | `student_guardian_links.notes` hidden (`OK_HIDDEN`) + AAL2 RPC present |
| `202612090001` | `202612090001_staff_provisioning_and_assignments.sql` | Verified on `classio-dev` | Staff invite provisioning & assignments |
| `202612090002` | `202612090002_transfers_rollover_and_history.sql` | Verified on `classio-dev` | Transfers, rollover, and history |
| `202612090003` | `202612090003_pilot_invites_register_recaps.sql` | Verified on `classio-dev` | Pilot invites, register drafts/versions, recaps |
| `202612090004` | `202612090004_pilot_hardening_and_boundaries.sql` | Verified on `classio-dev` | `staff_only_pilot = false` observed on `classio-dev` |
| `202612100001` | `202612100001_learning_storage_hardening.sql` | Verified on `classio-dev` | Re-audit confirmed 0 missing tables/RPCs |
| `202612150001` | `202612150001_staff_offboarding_authorization.sql` | Verified on `classio-dev` | `admin_set_staff_active` and `admin_issue_staff_invitation` present |
| `202612150002` | `202612150002_staff_invitation_activation.sql` | Verified on `classio-dev` | Re-audit confirmed 0 missing tables/RPCs |
| `202612150003` | `202612150003_staff_password_recovery.sql` | Verified on `classio-dev` | Re-audit confirmed 0 missing tables/RPCs |
| `202612170001` | `202612170001_assigned_teacher_message_receipts.sql` | Verified on `classio-dev` | Re-audit confirmed 0 missing tables/RPCs |

SQL Verification Suites: `supabase/tests/01` through `19` (`19_family_onboarding_test.sql`). `03_invitation_mfa_concurrency_test_plan.sql` is a live Auth/concurrency test plan.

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
