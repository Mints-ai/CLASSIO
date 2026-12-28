-- =============================================================================
-- CLASSIO Shared Supabase Hosted Schema Audit (Strictly Read-Only)
-- =============================================================================
-- Baseline: CLASSIO Web authoritative migration chain (18 migrations,
--           202612020001 through 202612170001, 43 tables, 109 routines).
--
-- Safety guarantees:
--   1. Runs inside BEGIN READ ONLY ... ROLLBACK with a 30s statement timeout.
--   2. Never invokes application routines (including SECURITY DEFINER helpers).
--   3. Never reads student, family, staff, message, or attendance records.
--   4. Never reads credentials, Auth users, secrets, or private signed URLs.
--   5. Handles missing schemas/tables gracefully using pg_catalog + guarded
--      metadata-only XML probes (no temp tables, no DDL, no mutations).
--   6. Produces ONE structured, CSV/JSON-exportable result set.
--
-- IMPORTANT: Catalog presence DOES NOT prove runtime authorization, RLS
-- effectiveness, Auth/SMTP configuration, or private Storage access control.
-- Execute only with a read-only / operator-approved role.
-- See docs/handover/hosted-schema-audit.md for execution and interpretation.
-- =============================================================================

BEGIN READ ONLY;
SET LOCAL statement_timeout = '30s';

WITH
expected_migrations(version, filename) AS (
  VALUES
    ('202612020001', '202612020001_core_schools_staff_academics.sql'),
    ('202612020002', '202612020002_families_guardians_links_invitations.sql'),
    ('202612020003', '202612020003_invitation_redemption_and_device_rpcs.sql'),
    ('202612030001', '202612030001_admissions_notifications_attendance.sql'),
    ('202612030002', '202612030002_timetable_family_reads.sql'),
    ('202612030003', '202612030003_fees_transport_assessments.sql'),
    ('202612030004', '202612030004_family_communications_learning.sql'),
    ('202612030005', '202612030005_private_learning_storage.sql'),
    ('202612080001', '202612080001_guardian_privacy_and_auth_hardening.sql'),
    ('202612090001', '202612090001_staff_provisioning_and_assignments.sql'),
    ('202612090002', '202612090002_transfers_rollover_and_history.sql'),
    ('202612090003', '202612090003_pilot_invites_register_recaps.sql'),
    ('202612090004', '202612090004_pilot_hardening_and_boundaries.sql'),
    ('202612100001', '202612100001_learning_storage_hardening.sql'),
    ('202612150001', '202612150001_staff_offboarding_authorization.sql'),
    ('202612150002', '202612150002_staff_invitation_activation.sql'),
    ('202612150003', '202612150003_staff_password_recovery.sql'),
    ('202612170001', '202612170001_assigned_teacher_message_receipts.sql')
),
expected_tables(schema_name, table_name, expect_rls, expected_col_count) AS (
  VALUES
    ('public', 'academic_years', true, 7),
    ('public', 'admission_applications', true, 14),
    ('public', 'assessment_results', true, 10),
    ('public', 'attendance_corrections', true, 11),
    ('public', 'attendance_drafts', true, 9),
    ('public', 'class_attendance_register_submissions', true, 9),
    ('public', 'class_attendance_registers', true, 9),
    ('public', 'classes', true, 7),
    ('public', 'deployment_settings', true, 3),
    ('public', 'enrollment_notifications', true, 7),
    ('public', 'enrollment_transitions', true, 16),
    ('public', 'families', true, 10),
    ('public', 'family_devices', true, 14),
    ('public', 'family_guardians', true, 13),
    ('public', 'family_invitations', true, 16),
    ('public', 'family_learning_responses', true, 6),
    ('public', 'family_student_links', true, 13),
    ('public', 'family_teacher_messages', true, 9),
    ('public', 'family_teacher_threads', true, 8),
    ('public', 'fee_charges', true, 9),
    ('public', 'fee_payments', true, 10),
    ('public', 'learning_attachments', true, 9),
    ('public', 'learning_post_reviews', true, 10),
    ('public', 'learning_post_revisions', true, 12),
    ('public', 'learning_post_write_requests', true, 6),
    ('public', 'pupil_attendance', true, 6),
    ('public', 'school_learning_posts', true, 18),
    ('public', 'school_staff', true, 10),
    ('public', 'school_timetable_periods', true, 13),
    ('public', 'schools', true, 6),
    ('public', 'staff_invitations', true, 14),
    ('public', 'student_enrollments', true, 11),
    ('public', 'student_guardian_links', true, 8),
    ('public', 'students', true, 8),
    ('public', 'teacher_class_assignments', true, 7),
    ('public', 'transport_assignments', true, 6),
    ('public', 'transport_boarding', true, 6),
    ('public', 'transport_routes', true, 9),
    ('public', 'user_profiles', true, 9),
    ('staff_activation', 'deliveries', false, 8),
    ('staff_activation', 'identities', false, 3),
    ('staff_recovery', 'budgets', false, 3),
    ('staff_recovery', 'resets', false, 4)
),
expected_columns(schema_name, table_name, column_name, expected_type) AS (
  VALUES
    ('public', 'academic_years', 'created_at', 'timestamp with time zone'),    ('public', 'academic_years', 'end_date', 'date'),    ('public', 'academic_years', 'id', 'uuid'),    ('public', 'academic_years', 'is_current', 'boolean'),    ('public', 'academic_years', 'name', 'text'),    ('public', 'academic_years', 'school_id', 'uuid'),    ('public', 'academic_years', 'start_date', 'date'),    ('public', 'admission_applications', 'academic_year_id', 'uuid'),    ('public', 'admission_applications', 'application_reference', 'text'),    ('public', 'admission_applications', 'class_id', 'uuid'),    ('public', 'admission_applications', 'created_at', 'timestamp with time zone'),    ('public', 'admission_applications', 'enrollment_id', 'uuid'),    ('public', 'admission_applications', 'guardian_contact', 'text'),    ('public', 'admission_applications', 'guardian_name', 'text'),    ('public', 'admission_applications', 'id', 'uuid'),    ('public', 'admission_applications', 'pupil_name', 'text'),    ('public', 'admission_applications', 'received_on', 'date'),    ('public', 'admission_applications', 'school_id', 'uuid'),    ('public', 'admission_applications', 'status', 'text'),    ('public', 'admission_applications', 'student_id', 'uuid'),    ('public', 'admission_applications', 'updated_at', 'timestamp with time zone'),    ('public', 'assessment_results', 'assessment', 'text'),    ('public', 'assessment_results', 'assessment_date', 'date'),    ('public', 'assessment_results', 'enrollment_id', 'uuid'),    ('public', 'assessment_results', 'id', 'uuid'),    ('public', 'assessment_results', 'max_score', 'numeric(8,2)'),    ('public', 'assessment_results', 'recorded_by', 'uuid'),    ('public', 'assessment_results', 'school_id', 'uuid'),    ('public', 'assessment_results', 'score', 'numeric(8,2)'),    ('public', 'assessment_results', 'subject', 'text'),    ('public', 'assessment_results', 'updated_at', 'timestamp with time zone'),    ('public', 'attendance_corrections', 'attendance_date', 'date'),    ('public', 'attendance_corrections', 'changed_by', 'uuid'),    ('public', 'attendance_corrections', 'class_id', 'uuid'),    ('public', 'attendance_corrections', 'created_at', 'timestamp with time zone'),    ('public', 'attendance_corrections', 'enrollment_id', 'uuid'),    ('public', 'attendance_corrections', 'id', 'uuid'),    ('public', 'attendance_corrections', 'new_status', 'text'),    ('public', 'attendance_corrections', 'previous_status', 'text'),    ('public', 'attendance_corrections', 'reason', 'text'),    ('public', 'attendance_corrections', 'register_version', 'integer'),    ('public', 'attendance_corrections', 'school_id', 'uuid'),    ('public', 'attendance_drafts', 'academic_year_id', 'uuid'),    ('public', 'attendance_drafts', 'attendance_date', 'date'),    ('public', 'attendance_drafts', 'base_version', 'integer'),    ('public', 'attendance_drafts', 'class_id', 'uuid'),    ('public', 'attendance_drafts', 'id', 'uuid'),    ('public', 'attendance_drafts', 'marks', 'jsonb'),    ('public', 'attendance_drafts', 'school_id', 'uuid'),    ('public', 'attendance_drafts', 'staff_id', 'uuid'),    ('public', 'attendance_drafts', 'updated_at', 'timestamp with time zone'),    ('public', 'class_attendance_register_submissions', 'attendance_date', 'date'),    ('public', 'class_attendance_register_submissions', 'class_id', 'uuid'),    ('public', 'class_attendance_register_submissions', 'correction_count', 'integer'),    ('public', 'class_attendance_register_submissions', 'created_at', 'timestamp with time zone'),    ('public', 'class_attendance_register_submissions', 'payload_hash', 'text'),    ('public', 'class_attendance_register_submissions', 'request_id', 'uuid'),    ('public', 'class_attendance_register_submissions', 'result_version', 'integer'),    ('public', 'class_attendance_register_submissions', 'saved_count', 'integer'),    ('public', 'class_attendance_register_submissions', 'school_id', 'uuid'),    ('public', 'class_attendance_registers', 'academic_year_id', 'uuid'),    ('public', 'class_attendance_registers', 'attendance_date', 'date'),    ('public', 'class_attendance_registers', 'class_id', 'uuid'),    ('public', 'class_attendance_registers', 'id', 'uuid'),    ('public', 'class_attendance_registers', 'last_saved_at', 'timestamp with time zone'),    ('public', 'class_attendance_registers', 'last_saved_by', 'uuid'),    ('public', 'class_attendance_registers', 'school_id', 'uuid'),    ('public', 'class_attendance_registers', 'updated_at', 'timestamp with time zone'),    ('public', 'class_attendance_registers', 'version', 'integer'),    ('public', 'classes', 'academic_year_id', 'uuid'),    ('public', 'classes', 'created_at', 'timestamp with time zone'),    ('public', 'classes', 'grade_code', 'text'),    ('public', 'classes', 'id', 'uuid'),    ('public', 'classes', 'name', 'text'),    ('public', 'classes', 'school_id', 'uuid'),    ('public', 'classes', 'subject_focus', 'text'),    ('public', 'deployment_settings', 'bool_value', 'boolean'),    ('public', 'deployment_settings', 'key', 'text'),    ('public', 'deployment_settings', 'updated_at', 'timestamp with time zone'),    ('public', 'enrollment_notifications', 'class_id', 'uuid'),    ('public', 'enrollment_notifications', 'created_at', 'timestamp with time zone'),    ('public', 'enrollment_notifications', 'enrollment_id', 'uuid'),    ('public', 'enrollment_notifications', 'id', 'uuid'),    ('public', 'enrollment_notifications', 'read_at', 'timestamp with time zone'),    ('public', 'enrollment_notifications', 'school_id', 'uuid'),    ('public', 'enrollment_notifications', 'staff_id', 'uuid'),    ('public', 'enrollment_transitions', 'created_at', 'timestamp with time zone'),    ('public', 'enrollment_transitions', 'effective_date', 'date'),    ('public', 'enrollment_transitions', 'from_academic_year_id', 'uuid'),    ('public', 'enrollment_transitions', 'from_class_id', 'uuid'),    ('public', 'enrollment_transitions', 'from_enrollment_id', 'uuid'),    ('public', 'enrollment_transitions', 'id', 'uuid'),    ('public', 'enrollment_transitions', 'new_roll_number', 'text'),    ('public', 'enrollment_transitions', 'performed_by', 'uuid'),    ('public', 'enrollment_transitions', 'reason', 'text'),    ('public', 'enrollment_transitions', 'request_id', 'uuid'),    ('public', 'enrollment_transitions', 'school_id', 'uuid'),    ('public', 'enrollment_transitions', 'student_id', 'uuid'),    ('public', 'enrollment_transitions', 'to_academic_year_id', 'uuid'),    ('public', 'enrollment_transitions', 'to_class_id', 'uuid'),    ('public', 'enrollment_transitions', 'to_enrollment_id', 'uuid'),    ('public', 'enrollment_transitions', 'transition_type', 'text'),    ('public', 'families', 'activated_at', 'timestamp with time zone'),    ('public', 'families', 'auth_user_id', 'uuid'),    ('public', 'families', 'created_at', 'timestamp with time zone'),    ('public', 'families', 'created_by', 'uuid'),    ('public', 'families', 'family_code', 'text'),    ('public', 'families', 'family_name', 'text'),    ('public', 'families', 'id', 'uuid'),    ('public', 'families', 'school_id', 'uuid'),    ('public', 'families', 'status', 'text'),    ('public', 'families', 'updated_at', 'timestamp with time zone'),    ('public', 'family_devices', 'auth_user_id', 'uuid'),    ('public', 'family_devices', 'created_at', 'timestamp with time zone'),    ('public', 'family_devices', 'device_identifier', 'text'),    ('public', 'family_devices', 'device_name', 'text'),    ('public', 'family_devices', 'family_id', 'uuid'),    ('public', 'family_devices', 'id', 'uuid'),    ('public', 'family_devices', 'last_active_at', 'timestamp with time zone'),    ('public', 'family_devices', 'platform', 'text'),    ('public', 'family_devices', 'push_token', 'text'),    ('public', 'family_devices', 'revoked_at', 'timestamp with time zone'),    ('public', 'family_devices', 'revoked_by', 'uuid'),    ('public', 'family_devices', 'revoked_reason', 'text'),    ('public', 'family_devices', 'school_id', 'uuid'),    ('public', 'family_devices', 'session_id', 'uuid'),    ('public', 'family_guardians', 'consent_photos', 'boolean'),    ('public', 'family_guardians', 'consent_recorded_at', 'timestamp with time zone'),    ('public', 'family_guardians', 'created_at', 'timestamp with time zone'),    ('public', 'family_guardians', 'email', 'text'),    ('public', 'family_guardians', 'family_id', 'uuid'),    ('public', 'family_guardians', 'full_name', 'text'),    ('public', 'family_guardians', 'id', 'uuid'),    ('public', 'family_guardians', 'is_primary_contact', 'boolean'),    ('public', 'family_guardians', 'phone', 'text'),    ('public', 'family_guardians', 'receives_notices', 'boolean'),    ('public', 'family_guardians', 'relationship', 'text'),    ('public', 'family_guardians', 'school_id', 'uuid'),    ('public', 'family_guardians', 'updated_at', 'timestamp with time zone'),    ('public', 'family_invitations', 'accepted_at', 'timestamp with time zone'),    ('public', 'family_invitations', 'accepted_by_user_id', 'uuid'),    ('public', 'family_invitations', 'created_at', 'timestamp with time zone'),    ('public', 'family_invitations', 'expires_at', 'timestamp with time zone'),    ('public', 'family_invitations', 'family_id', 'uuid'),    ('public', 'family_invitations', 'family_student_link_id', 'uuid'),    ('public', 'family_invitations', 'id', 'uuid'),    ('public', 'family_invitations', 'invited_by', 'uuid'),    ('public', 'family_invitations', 'recipient_channel', 'text'),    ('public', 'family_invitations', 'recipient_email', 'text'),    ('public', 'family_invitations', 'recipient_phone', 'text'),    ('public', 'family_invitations', 'revoked_at', 'timestamp with time zone'),    ('public', 'family_invitations', 'revoked_by', 'uuid'),    ('public', 'family_invitations', 'school_id', 'uuid'),    ('public', 'family_invitations', 'status', 'text'),    ('public', 'family_invitations', 'token_hash', 'text'),    ('public', 'family_learning_responses', 'enrollment_id', 'uuid'),    ('public', 'family_learning_responses', 'family_id', 'uuid'),    ('public', 'family_learning_responses', 'post_id', 'uuid'),    ('public', 'family_learning_responses', 'response', 'text'),    ('public', 'family_learning_responses', 'school_id', 'uuid'),    ('public', 'family_learning_responses', 'updated_at', 'timestamp with time zone'),    ('public', 'family_student_links', 'created_at', 'timestamp with time zone'),    ('public', 'family_student_links', 'family_id', 'uuid'),    ('public', 'family_student_links', 'id', 'uuid'),    ('public', 'family_student_links', 'relationship_note', 'text'),    ('public', 'family_student_links', 'revocation_reason', 'text'),    ('public', 'family_student_links', 'revoked_at', 'timestamp with time zone'),    ('public', 'family_student_links', 'revoked_by', 'uuid'),    ('public', 'family_student_links', 'school_id', 'uuid'),    ('public', 'family_student_links', 'status', 'text'),    ('public', 'family_student_links', 'student_id', 'uuid'),    ('public', 'family_student_links', 'updated_at', 'timestamp with time zone'),    ('public', 'family_student_links', 'verified_at', 'timestamp with time zone'),    ('public', 'family_student_links', 'verified_by', 'uuid'),    ('public', 'family_teacher_messages', 'body', 'text'),    ('public', 'family_teacher_messages', 'created_at', 'timestamp with time zone'),    ('public', 'family_teacher_messages', 'delivered_at', 'timestamp with time zone'),    ('public', 'family_teacher_messages', 'id', 'uuid'),    ('public', 'family_teacher_messages', 'request_id', 'uuid'),    ('public', 'family_teacher_messages', 'school_id', 'uuid'),    ('public', 'family_teacher_messages', 'sender_role', 'text'),    ('public', 'family_teacher_messages', 'sender_user_id', 'uuid'),    ('public', 'family_teacher_messages', 'thread_id', 'uuid'),    ('public', 'family_teacher_threads', 'created_at', 'timestamp with time zone'),    ('public', 'family_teacher_threads', 'enrollment_id', 'uuid'),    ('public', 'family_teacher_threads', 'family_id', 'uuid'),    ('public', 'family_teacher_threads', 'id', 'uuid'),    ('public', 'family_teacher_threads', 'last_message_at', 'timestamp with time zone'),    ('public', 'family_teacher_threads', 'opened_by', 'text'),    ('public', 'family_teacher_threads', 'school_id', 'uuid'),    ('public', 'family_teacher_threads', 'teacher_id', 'uuid'),    ('public', 'fee_charges', 'amount_paise', 'integer'),    ('public', 'fee_charges', 'created_at', 'timestamp with time zone'),    ('public', 'fee_charges', 'due_date', 'date'),    ('public', 'fee_charges', 'enrollment_id', 'uuid'),    ('public', 'fee_charges', 'id', 'uuid'),    ('public', 'fee_charges', 'label', 'text'),    ('public', 'fee_charges', 'payment_version', 'integer'),    ('public', 'fee_charges', 'request_id', 'uuid'),    ('public', 'fee_charges', 'school_id', 'uuid'),    ('public', 'fee_payments', 'amount_paise', 'integer'),    ('public', 'fee_payments', 'charge_id', 'uuid'),    ('public', 'fee_payments', 'created_at', 'timestamp with time zone'),    ('public', 'fee_payments', 'id', 'uuid'),    ('public', 'fee_payments', 'method', 'text'),    ('public', 'fee_payments', 'paid_on', 'date'),    ('public', 'fee_payments', 'recorded_by', 'uuid'),    ('public', 'fee_payments', 'reference', 'text'),    ('public', 'fee_payments', 'request_id', 'uuid'),    ('public', 'fee_payments', 'school_id', 'uuid'),    ('public', 'learning_attachments', 'created_at', 'timestamp with time zone'),    ('public', 'learning_attachments', 'filename', 'text'),    ('public', 'learning_attachments', 'id', 'uuid'),    ('public', 'learning_attachments', 'mime_type', 'text'),    ('public', 'learning_attachments', 'object_path', 'text'),    ('public', 'learning_attachments', 'post_id', 'uuid'),    ('public', 'learning_attachments', 'school_id', 'uuid'),    ('public', 'learning_attachments', 'size_bytes', 'integer'),    ('public', 'learning_attachments', 'status', 'text'),    ('public', 'learning_post_reviews', 'created_at', 'timestamp with time zone'),    ('public', 'learning_post_reviews', 'decided_by', 'uuid'),    ('public', 'learning_post_reviews', 'decision', 'text'),    ('public', 'learning_post_reviews', 'from_status', 'text'),    ('public', 'learning_post_reviews', 'id', 'uuid'),    ('public', 'learning_post_reviews', 'post_id', 'uuid'),    ('public', 'learning_post_reviews', 'review_note', 'text'),    ('public', 'learning_post_reviews', 'revision_number', 'integer'),    ('public', 'learning_post_reviews', 'school_id', 'uuid'),    ('public', 'learning_post_reviews', 'to_status', 'text'),    ('public', 'learning_post_revisions', 'body', 'text'),    ('public', 'learning_post_revisions', 'created_at', 'timestamp with time zone'),    ('public', 'learning_post_revisions', 'due_date', 'date'),    ('public', 'learning_post_revisions', 'edited_by', 'uuid'),    ('public', 'learning_post_revisions', 'event_location', 'text'),    ('public', 'learning_post_revisions', 'id', 'uuid'),    ('public', 'learning_post_revisions', 'kind', 'text'),    ('public', 'learning_post_revisions', 'post_id', 'uuid'),    ('public', 'learning_post_revisions', 'revision_number', 'integer'),    ('public', 'learning_post_revisions', 'school_id', 'uuid'),    ('public', 'learning_post_revisions', 'status', 'text'),    ('public', 'learning_post_revisions', 'title', 'text'),    ('public', 'learning_post_write_requests', 'author_staff_id', 'uuid'),    ('public', 'learning_post_write_requests', 'created_at', 'timestamp with time zone'),    ('public', 'learning_post_write_requests', 'payload_hash', 'text'),    ('public', 'learning_post_write_requests', 'post_id', 'uuid'),    ('public', 'learning_post_write_requests', 'request_id', 'uuid'),    ('public', 'learning_post_write_requests', 'school_id', 'uuid'),    ('public', 'pupil_attendance', 'attendance_date', 'date'),    ('public', 'pupil_attendance', 'enrollment_id', 'uuid'),    ('public', 'pupil_attendance', 'recorded_by', 'uuid'),    ('public', 'pupil_attendance', 'school_id', 'uuid'),    ('public', 'pupil_attendance', 'status', 'text'),    ('public', 'pupil_attendance', 'updated_at', 'timestamp with time zone'),    ('public', 'school_learning_posts', 'academic_year_id', 'uuid'),    ('public', 'school_learning_posts', 'approved_at', 'timestamp with time zone'),    ('public', 'school_learning_posts', 'approved_by', 'uuid'),    ('public', 'school_learning_posts', 'author_staff_id', 'uuid'),    ('public', 'school_learning_posts', 'body', 'text'),    ('public', 'school_learning_posts', 'class_id', 'uuid'),    ('public', 'school_learning_posts', 'created_at', 'timestamp with time zone'),    ('public', 'school_learning_posts', 'due_date', 'date'),    ('public', 'school_learning_posts', 'event_location', 'text'),    ('public', 'school_learning_posts', 'id', 'uuid'),    ('public', 'school_learning_posts', 'kind', 'text'),    ('public', 'school_learning_posts', 'replaces_post_id', 'uuid'),    ('public', 'school_learning_posts', 'request_id', 'uuid'),    ('public', 'school_learning_posts', 'review_note', 'text'),    ('public', 'school_learning_posts', 'school_id', 'uuid'),    ('public', 'school_learning_posts', 'status', 'text'),    ('public', 'school_learning_posts', 'title', 'text'),    ('public', 'school_learning_posts', 'updated_at', 'timestamp with time zone'),    ('public', 'school_staff', 'created_at', 'timestamp with time zone'),    ('public', 'school_staff', 'email', 'text'),    ('public', 'school_staff', 'full_name', 'text'),    ('public', 'school_staff', 'id', 'uuid'),    ('public', 'school_staff', 'is_active', 'boolean'),    ('public', 'school_staff', 'school_id', 'uuid'),    ('public', 'school_staff', 'staff_role', 'text'),    ('public', 'school_staff', 'title', 'text'),    ('public', 'school_staff', 'updated_at', 'timestamp with time zone'),    ('public', 'school_staff', 'user_id', 'uuid'),    ('public', 'school_timetable_periods', 'academic_year_id', 'uuid'),    ('public', 'school_timetable_periods', 'class_id', 'uuid'),    ('public', 'school_timetable_periods', 'day_of_week', 'smallint'),    ('public', 'school_timetable_periods', 'description', 'text'),    ('public', 'school_timetable_periods', 'end_minute', 'integer'),    ('public', 'school_timetable_periods', 'id', 'uuid'),    ('public', 'school_timetable_periods', 'room', 'text'),    ('public', 'school_timetable_periods', 'school_id', 'uuid'),    ('public', 'school_timetable_periods', 'start_minute', 'integer'),    ('public', 'school_timetable_periods', 'subject', 'text'),    ('public', 'school_timetable_periods', 'teacher_id', 'uuid'),    ('public', 'school_timetable_periods', 'title', 'text'),    ('public', 'school_timetable_periods', 'updated_at', 'timestamp with time zone'),    ('public', 'schools', 'code', 'text'),    ('public', 'schools', 'created_at', 'timestamp with time zone'),    ('public', 'schools', 'id', 'uuid'),    ('public', 'schools', 'name', 'text'),    ('public', 'schools', 'status', 'text'),    ('public', 'schools', 'updated_at', 'timestamp with time zone'),    ('public', 'staff_invitations', 'accepted_at', 'timestamp with time zone'),    ('public', 'staff_invitations', 'accepted_by_user_id', 'uuid'),    ('public', 'staff_invitations', 'created_at', 'timestamp with time zone'),    ('public', 'staff_invitations', 'expires_at', 'timestamp with time zone'),    ('public', 'staff_invitations', 'id', 'uuid'),    ('public', 'staff_invitations', 'invited_by', 'uuid'),    ('public', 'staff_invitations', 'recipient_email', 'text'),    ('public', 'staff_invitations', 'revoked_at', 'timestamp with time zone'),    ('public', 'staff_invitations', 'revoked_by', 'uuid'),    ('public', 'staff_invitations', 'school_id', 'uuid'),    ('public', 'staff_invitations', 'staff_id', 'uuid'),    ('public', 'staff_invitations', 'staff_role', 'text'),    ('public', 'staff_invitations', 'status', 'text'),    ('public', 'staff_invitations', 'token_hash', 'text'),    ('public', 'student_enrollments', 'academic_year_id', 'uuid'),    ('public', 'student_enrollments', 'class_id', 'uuid'),    ('public', 'student_enrollments', 'created_at', 'timestamp with time zone'),    ('public', 'student_enrollments', 'ended_at', 'date'),    ('public', 'student_enrollments', 'enrolled_at', 'date'),    ('public', 'student_enrollments', 'id', 'uuid'),    ('public', 'student_enrollments', 'roll_number', 'text'),    ('public', 'student_enrollments', 'school_id', 'uuid'),    ('public', 'student_enrollments', 'status', 'text'),    ('public', 'student_enrollments', 'student_id', 'uuid'),    ('public', 'student_enrollments', 'updated_at', 'timestamp with time zone'),    ('public', 'student_guardian_links', 'contact_role', 'text'),    ('public', 'student_guardian_links', 'created_at', 'timestamp with time zone'),    ('public', 'student_guardian_links', 'family_id', 'uuid'),    ('public', 'student_guardian_links', 'guardian_id', 'uuid'),    ('public', 'student_guardian_links', 'id', 'uuid'),    ('public', 'student_guardian_links', 'notes', 'text'),    ('public', 'student_guardian_links', 'school_id', 'uuid'),    ('public', 'student_guardian_links', 'student_id', 'uuid'),    ('public', 'students', 'admission_code', 'text'),    ('public', 'students', 'created_at', 'timestamp with time zone'),    ('public', 'students', 'date_of_birth', 'date'),    ('public', 'students', 'full_name', 'text'),    ('public', 'students', 'id', 'uuid'),    ('public', 'students', 'school_id', 'uuid'),    ('public', 'students', 'status', 'text'),    ('public', 'students', 'updated_at', 'timestamp with time zone'),    ('public', 'teacher_class_assignments', 'academic_year_id', 'uuid'),    ('public', 'teacher_class_assignments', 'assigned_at', 'timestamp with time zone'),    ('public', 'teacher_class_assignments', 'class_id', 'uuid'),    ('public', 'teacher_class_assignments', 'id', 'uuid'),    ('public', 'teacher_class_assignments', 'is_primary', 'boolean'),    ('public', 'teacher_class_assignments', 'school_id', 'uuid'),    ('public', 'teacher_class_assignments', 'staff_id', 'uuid'),    ('public', 'transport_assignments', 'dropoff_time', 'time without time zone'),    ('public', 'transport_assignments', 'enrollment_id', 'uuid'),    ('public', 'transport_assignments', 'pickup_time', 'time without time zone'),    ('public', 'transport_assignments', 'route_id', 'uuid'),    ('public', 'transport_assignments', 'school_id', 'uuid'),    ('public', 'transport_assignments', 'stop_name', 'text'),    ('public', 'transport_boarding', 'enrollment_id', 'uuid'),    ('public', 'transport_boarding', 'recorded_by', 'uuid'),    ('public', 'transport_boarding', 'school_id', 'uuid'),    ('public', 'transport_boarding', 'status', 'text'),    ('public', 'transport_boarding', 'trip_date', 'date'),    ('public', 'transport_boarding', 'updated_at', 'timestamp with time zone'),    ('public', 'transport_routes', 'driver_name', 'text'),    ('public', 'transport_routes', 'driver_phone', 'text'),    ('public', 'transport_routes', 'id', 'uuid'),    ('public', 'transport_routes', 'name', 'text'),    ('public', 'transport_routes', 'notice', 'text'),    ('public', 'transport_routes', 'school_id', 'uuid'),    ('public', 'transport_routes', 'trip_status', 'text'),    ('public', 'transport_routes', 'updated_at', 'timestamp with time zone'),    ('public', 'transport_routes', 'vehicle', 'text'),    ('public', 'user_profiles', 'created_at', 'timestamp with time zone'),    ('public', 'user_profiles', 'email', 'text'),    ('public', 'user_profiles', 'full_name', 'text'),    ('public', 'user_profiles', 'id', 'uuid'),    ('public', 'user_profiles', 'phone', 'text'),    ('public', 'user_profiles', 'role', 'text'),    ('public', 'user_profiles', 'school_id', 'uuid'),    ('public', 'user_profiles', 'status', 'text'),    ('public', 'user_profiles', 'updated_at', 'timestamp with time zone'),    ('staff_activation', 'deliveries', 'attempted_at', 'timestamp with time zone'),    ('staff_activation', 'deliveries', 'attempts', 'integer'),    ('staff_activation', 'deliveries', 'birth_marker', 'uuid'),    ('staff_activation', 'deliveries', 'claim', 'uuid'),    ('staff_activation', 'deliveries', 'invitation_id', 'uuid'),    ('staff_activation', 'deliveries', 'request_id', 'uuid'),    ('staff_activation', 'deliveries', 'staff_id', 'uuid'),    ('staff_activation', 'deliveries', 'state', 'text'),    ('staff_activation', 'identities', 'password_set_at', 'timestamp with time zone'),    ('staff_activation', 'identities', 'staff_id', 'uuid'),    ('staff_activation', 'identities', 'user_id', 'uuid'),    ('staff_recovery', 'budgets', 'attempts', 'integer'),    ('staff_recovery', 'budgets', 'bucket', 'text'),    ('staff_recovery', 'budgets', 'expires_at', 'timestamp with time zone'),    ('staff_recovery', 'resets', 'claim', 'uuid'),    ('staff_recovery', 'resets', 'expires_at', 'timestamp with time zone'),    ('staff_recovery', 'resets', 'session_id', 'uuid'),    ('staff_recovery', 'resets', 'user_id', 'uuid')
),
expected_routines(schema_name, routine_name, arg_types, expected_return, expect_secdef, expected_search_path) AS (
  VALUES
    ('public', 'acknowledge_family_messages', 'uuid, uuid, uuid[]', 'integer', true, 'public,'),
    ('public', 'add_school_family_child', 'uuid, uuid, uuid', 'uuid', true, 'public,'),
    ('public', 'admin_assign_teacher_class', 'uuid, uuid, uuid, uuid, boolean', 'uuid', true, 'public,'),
    ('public', 'admin_begin_staff_invitation_delivery', 'uuid, uuid, uuid, text', 'jsonb', true, 'pg_catalog,'),
    ('public', 'admin_complete_enrollment', 'uuid, uuid, date, boolean, uuid, text', 'boolean', true, 'public,'),
    ('public', 'admin_create_academic_year', 'uuid, text, date, date, boolean', 'uuid', true, 'public,'),
    ('public', 'admin_create_class', 'uuid, uuid, text, text, text', 'uuid', true, 'public,'),
    ('public', 'admin_issue_staff_invitation', 'uuid, uuid, text, integer', 'uuid', true, 'public,'),
    ('public', 'admin_promote_enrollment', 'uuid, uuid, uuid, uuid, text, date, uuid, text', 'uuid', true, 'public,'),
    ('public', 'admin_provision_staff', 'uuid, text, text, text, text, uuid', 'table ( staff_id uuid, user_id uuid, staff_role text, full_name text, email text, title text, is_active boolean, linked boolean )', true, 'public,'),
    ('public', 'admin_remove_teacher_class', 'uuid, uuid, uuid, uuid', 'boolean', true, 'public,'),
    ('public', 'admin_revoke_family_invitation', 'uuid', 'void', true, 'public,'),
    ('public', 'admin_revoke_family_student_link', 'uuid, text', 'void', true, 'public,'),
    ('public', 'admin_revoke_staff_invitation', 'uuid, uuid', 'boolean', true, 'public,'),
    ('public', 'admin_set_current_academic_year', 'uuid, uuid', 'boolean', true, 'public,'),
    ('public', 'admin_set_family_status', 'uuid, text', 'void', true, 'public,'),
    ('public', 'admin_set_staff_active', 'uuid, uuid, boolean', 'boolean', true, 'public,'),
    ('public', 'admin_transfer_enrollment', 'uuid, uuid, uuid, text, date, uuid, text, boolean', 'uuid', true, 'public,'),
    ('public', 'admin_verify_family_student_link', 'uuid', 'void', true, 'public,'),
    ('public', 'assign_transport', 'uuid, uuid, uuid, text, time without time zone, time without time zone', 'boolean', true, 'public,pg_temp'),
    ('public', 'can_access_family_teacher_thread', 'uuid, uuid', 'boolean', true, 'public,'),
    ('public', 'can_manage_learning_attachment', 'uuid, uuid', 'boolean', true, 'public,pg_temp'),
    ('public', 'can_read_learning_object', 'text', 'boolean', true, 'public,pg_temp'),
    ('public', 'can_read_learning_post', 'uuid, uuid', 'boolean', true, 'public,'),
    ('public', 'can_remove_learning_object', 'text', 'boolean', true, 'public,pg_temp'),
    ('public', 'can_staff_operate_enrollment', 'uuid, uuid', 'boolean', true, 'public,pg_temp'),
    ('public', 'can_upload_learning_object', 'text', 'boolean', true, 'public,pg_temp'),
    ('public', 'cancel_learning_attachment', 'uuid', 'boolean', true, 'public,pg_temp'),
    ('public', 'check_family_invitation', 'text, text', 'boolean', true, 'public,'),
    ('public', 'check_staff_invitation_confirmation', 'text, text, text', 'boolean', true, 'pg_catalog,'),
    ('public', 'check_staff_invitation', 'text, text', 'boolean', true, 'public,'),
    ('public', 'cleanup_on_family_link_revocation', '', 'trigger', true, 'public,'),
    ('public', 'cleanup_stale_pending_attachments', 'interval', 'integer', true, 'public,'),
    ('public', 'clear_family_device_push_token', 'uuid', 'void', true, 'public,'),
    ('public', 'confirm_admission', 'uuid, uuid, text, text', 'uuid', true, 'public,pg_temp'),
    ('public', 'create_fee_charge_idempotent', 'uuid, uuid, text, date, integer, uuid', 'uuid', true, 'public,'),
    ('public', 'create_fee_charge', 'uuid, uuid, text, date, integer', 'uuid', true, 'public,pg_temp'),
    ('public', 'current_active_family_id', '', 'uuid', true, 'public,'),
    ('public', 'current_user_role', '', 'text', true, 'public,'),
    ('public', 'current_user_school_id', '', 'uuid', true, 'public,'),
    ('public', 'discard_class_attendance_draft', 'uuid, uuid, date', 'boolean', true, 'public,'),
    ('public', 'enforce_active_teacher_assignment', '', 'trigger', true, 'public,'),
    ('public', 'enforce_family_insert_defaults', '', 'trigger', false, 'public,'),
    ('public', 'enforce_family_invitation_integrity', '', 'trigger', false, 'public,'),
    ('public', 'enforce_family_student_link_lifecycle', '', 'trigger', false, 'public,'),
    ('public', 'enforce_student_guardian_link_consistency', '', 'trigger', true, 'public,'),
    ('public', 'enforce_verified_staff_invite_link', '', 'trigger', true, 'public,'),
    ('public', 'family_teacher_relationship_valid', 'uuid, uuid, uuid, uuid', 'boolean', true, 'public,'),
    ('public', 'finalize_learning_attachment', 'uuid', 'boolean', true, 'public,'),
    ('public', 'finish_staff_invitation_delivery', 'uuid, boolean', 'boolean', true, 'pg_catalog,'),
    ('public', 'get_admin_student_guardian_links', 'uuid, uuid', 'table ( id uuid, school_id uuid, student_id uuid, family_id uuid, guardian_id uuid, contact_role text, notes text, created_at timestamp with time zone )', true, 'public,'),
    ('public', 'get_class_attendance_state', 'uuid, uuid, date', 'jsonb', true, 'public,'),
    ('public', 'get_family_message_contacts', 'uuid', 'table(teacher_id uuid, teacher_name text, school_id uuid, family_id uuid)', true, 'public,'),
    ('public', 'get_learning_attachments', 'uuid, uuid', 'table(id uuid,object_path text,filename text,mime_type text,size_bytes integer,status text)', true, 'public,pg_temp'),
    ('public', 'get_my_child_attendance', 'uuid', 'table(attendance_date date, status text)', true, 'public,'),
    ('public', 'get_my_child_fees', 'uuid', 'table(id uuid, label text, due_date date, amount_paise integer, paid_paise bigint)', true, 'public,'),
    ('public', 'get_my_child_learning_posts', 'uuid', 'table(id uuid, school_id uuid, kind text, title text, body text, due_date date, event_location text, created_at timestamp with time zone, response text)', true, 'public,'),
    ('public', 'get_my_child_progress', 'uuid', 'table(id uuid, subject text, assessment text, assessment_date date, score numeric, max_score numeric)', true, 'public,'),
    ('public', 'get_my_child_transport', 'uuid', 'table(route_name text, vehicle text, driver_name text, driver_phone text, stop_name text, pickup_time time, dropoff_time time, trip_status text, notice text, boarding_status text)', true, 'public,'),
    ('public', 'get_my_family_children', '', 'table(student_id uuid, enrollment_id uuid, school_id uuid, academic_year_id uuid, class_id uuid, class_name text, pupil_name text, roll_number text)', true, 'public,'),
    ('public', 'get_my_family_enrollment_history', '', 'table ( enrollment_id uuid, student_id uuid, school_id uuid, academic_year_id uuid, academic_year_name text, is_current_year boolean, class_id uuid, class_name text, roll_number text, status text, enrolled_at date, ended_at date, pupil_name text )', true, 'public,'),
    ('public', 'get_teacher_message_contacts', '', 'table(enrollment_id uuid, family_id uuid, teacher_id uuid, school_id uuid, pupil_name text, family_name text, class_name text)', true, 'public,'),
    ('public', 'get_teacher_student_contacts', 'uuid, uuid', 'table ( guardian_id uuid, full_name text, relationship text, phone text, contact_role text, is_primary_contact boolean )', true, 'public,'),
    ('public', 'guard_learning_post_attachments', '', 'trigger', true, 'public,pg_temp'),
    ('public', 'has_admin_mfa', '', 'boolean', true, 'public,'),
    ('public', 'is_assigned_teacher', 'uuid, uuid', 'boolean', true, 'public,'),
    ('public', 'is_family_for_current_class', 'uuid, uuid', 'boolean', true, 'public,'),
    ('public', 'is_school_admin', 'uuid', 'boolean', true, 'public,'),
    ('public', 'is_staff_only_pilot_mode', '', 'boolean', true, 'public,'),
    ('public', 'is_teacher_authorized_for_guardian', 'uuid, uuid, uuid', 'boolean', true, 'public,'),
    ('public', 'is_teacher_for_student', 'uuid, uuid', 'boolean', true, 'public,'),
    ('public', 'is_verified_family_for_student', 'uuid, uuid', 'boolean', true, 'public,'),
    ('public', 'issue_family_invitation', 'uuid, uuid, text, text, text', 'uuid', true, 'public,'),
    ('public', 'list_my_conversations', '', 'table(id uuid, school_id uuid, enrollment_id uuid, pupil_name text, counterpart text, last_message_at timestamp with time zone)', true, 'public,'),
    ('public', 'list_school_family_links', 'uuid', 'table(family_id uuid, family_name text, family_status text, link_id uuid, student_id uuid, pupil_name text, link_status text, invitation_id uuid, invitation_status text, expires_at timestamp with time zone)', true, 'public,'),
    ('public', 'mark_enrollment_notification_read', 'uuid', 'boolean', true, 'public,pg_temp'),
    ('public', 'notify_teacher_enrollment', '', 'trigger', true, 'public,pg_temp'),
    ('public', 'open_family_teacher_thread', 'uuid, uuid, uuid, uuid', 'uuid', true, 'public,'),
    ('public', 'prevent_sensitive_device_mutation', '', 'trigger', false, 'public,'),
    ('public', 'prevent_sensitive_family_mutation', '', 'trigger', false, 'public,'),
    ('public', 'prevent_sensitive_profile_mutation', '', 'trigger', false, 'public,'),
    ('public', 'record_fee_payment', 'uuid, uuid, integer, date, text, text, uuid', 'uuid', true, 'public,pg_temp'),
    ('public', 'record_pupil_attendance', 'uuid, uuid, text', 'boolean', true, 'public,'),
    ('public', 'record_transport_boarding', 'uuid, uuid, text', 'boolean', true, 'public,pg_temp'),
    ('public', 'redeem_family_invitation', 'text', 'jsonb', true, 'public,'),
    ('public', 'redeem_staff_invitation', 'text', 'jsonb', true, 'public,'),
    ('public', 'register_learning_attachment', 'uuid, uuid, text, text, integer', 'table(id uuid,object_path text)', true, 'public,pg_temp'),
    ('public', 'reissue_family_invitation', 'uuid, uuid, text, text', 'uuid', true, 'public,'),
    ('public', 'remove_timetable_period', 'uuid, uuid, timestamp with time zone', 'boolean', true, 'public,pg_temp'),
    ('public', 'revoke_family_device', 'uuid, text', 'void', true, 'public,'),
    ('public', 'save_assessment_result', 'uuid, uuid, text, text, date, numeric, numeric', 'uuid', true, 'public,pg_temp'),
    ('public', 'save_class_attendance_draft', 'uuid, uuid, date, integer, jsonb, boolean', 'timestamp with time zone', true, 'public,'),
    ('public', 'save_class_attendance_register', 'uuid, uuid, date, integer, jsonb, uuid, text', 'jsonb', true, 'public,'),
    ('public', 'save_learning_post_idempotent', 'uuid, uuid, uuid, text, text, text, date, text, uuid, uuid, timestamp with time zone, uuid', 'uuid', true, 'public,'),
    ('public', 'save_learning_post', 'uuid, uuid, uuid, text, text, text, date, text, uuid, timestamp with time zone', 'uuid', true, 'public,'),
    ('public', 'save_timetable_period', 'uuid, uuid, uuid, uuid, smallint, integer, integer, text, text, text, text, uuid, timestamp with time zone', 'uuid', true, 'public,pg_temp'),
    ('public', 'save_transport_route', 'uuid, text, text, text, text, text, text, uuid, timestamp with time zone', 'uuid', true, 'public,pg_temp'),
    ('public', 'send_family_teacher_message', 'uuid, uuid, text, uuid', 'uuid', true, 'public,'),
    ('public', 'set_family_learning_response', 'uuid, uuid, text', 'boolean', true, 'public,'),
    ('public', 'staff_invitation_activation_state', 'text', 'text', true, 'pg_catalog,'),
    ('public', 'staff_invitation_delivery_context', 'uuid', 'jsonb', true, 'pg_catalog,'),
    ('public', 'staff_recovery_claim_reset', 'uuid, uuid, uuid, uuid, boolean', 'boolean', true, 'pg_catalog,'),
    ('public', 'staff_recovery_eligibility', 'text, uuid', 'jsonb', true, 'pg_catalog,'),
    ('public', 'staff_recovery_take_budget', 'text', 'boolean', true, 'pg_catalog,'),
    ('public', 'transition_learning_post', 'uuid, uuid, text, text, timestamp with time zone', 'boolean', true, 'public,'),
    ('staff_activation', 'bind_identity', '', 'trigger', true, 'pg_catalog,'),
    ('staff_activation', 'guard_initial_password', '', 'trigger', true, 'pg_catalog,'),
    ('staff_activation', 'is_pending', 'staff_invitations', 'boolean', false, 'pg_catalog,'),
    ('staff_activation', 'require_password_for_redemption', '', 'trigger', true, 'pg_catalog,')
),
mobile_watchlist(schema_name, object_name, category) AS (
  VALUES
    ('public', 'is_my_verified_student', 'compat_rpc'),
    ('public', 'mark_school_notice_read', 'compat_rpc'),
    ('public', 'respond_event', 'compat_rpc'),
    ('public', 'report_absence', 'compat_rpc'),
    ('public', 'post_reading_group', 'compat_rpc'),
    ('public', 'add_study_block', 'compat_rpc'),
    ('public', 'submit_transport_update', 'compat_rpc'),
    ('public', 'withdraw_transport_update', 'compat_rpc'),
    ('public', 'join_club', 'compat_rpc'),
    ('public', 'leave_club', 'compat_rpc'),
    ('public', 'start_thread', 'compat_rpc'),
    ('public', 'send_mobile_family_message', 'compat_rpc'),
    ('public', 'report_message', 'compat_rpc'),
    ('public', 'accept_invite', 'missing_mobile_contract'),
    ('public', 'current_guardian_id', 'missing_mobile_contract'),
    ('public', 'register_device', 'missing_mobile_contract'),
    ('public', 'remove_device', 'missing_mobile_contract'),
    ('public', 'delete_guardian_account', 'missing_mobile_contract'),
    ('public', 'my_school_notices', 'compat_relation'),
    ('public', 'notice_reads', 'compat_relation'),
    ('public', 'child_learning_materials', 'compat_relation'),
    ('public', 'reading_group_posts', 'compat_relation'),
    ('public', 'study_blocks', 'compat_relation'),
    ('public', 'transport_trip_updates', 'compat_relation'),
    ('public', 'child_observations', 'compat_relation'),
    ('public', 'notification_settings', 'compat_relation'),
    ('public', 'guardian_devices', 'compat_relation'),
    ('public', 'club_memberships', 'compat_relation'),
    ('public', 'clubs', 'compat_relation'),
    ('public', 'message_reports', 'compat_relation'),
    ('public', 'absence_reports', 'compat_relation'),
    ('public', 'school_events', 'compat_relation')
),

-- Optional metadata-only probes via query_to_xml so missing schemas/tables never abort the audit.
ledger_probe AS (
  SELECT
    to_regclass('supabase_migrations.schema_migrations') IS NOT NULL AS ledger_exists,
    CASE
      WHEN to_regclass('supabase_migrations.schema_migrations') IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM information_schema.columns
          WHERE table_schema = 'supabase_migrations'
            AND table_name = 'schema_migrations'
            AND column_name = 'version'
        )
      THEN query_to_xml(
        'SELECT version::text AS version FROM supabase_migrations.schema_migrations WHERE version::text ~ ''^[0-9]{12}'' ORDER BY 1',
        false, false, ''
      )
      ELSE NULL
    END AS ledger_xml
),
observed_ledger AS (
  SELECT (xpath('/row/version/text()', row_xml))[1]::text AS version
  FROM ledger_probe lp,
       unnest(xpath('/table/row', coalesce(lp.ledger_xml, ''::xml))) AS row_xml
  WHERE lp.ledger_xml IS NOT NULL
),
pilot_probe AS (
  SELECT
    to_regclass('public.deployment_settings') IS NOT NULL AS table_exists,
    CASE
      WHEN to_regclass('public.deployment_settings') IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'deployment_settings'
        )
      THEN query_to_xml(
        'SELECT key::text AS key, bool_value::text AS bool_value, updated_at::text AS updated_at FROM public.deployment_settings WHERE key = ''staff_only_pilot''',
        false, false, ''
      )
      ELSE NULL
    END AS pilot_xml
),
bucket_probe AS (
  SELECT
    to_regclass('storage.buckets') IS NOT NULL AS table_exists,
    CASE
      WHEN to_regclass('storage.buckets') IS NOT NULL
      THEN query_to_xml(
        'SELECT id::text AS id, name::text AS name, public::text AS is_public, coalesce(file_size_limit::text, '''') AS file_size_limit, coalesce(array_to_string(allowed_mime_types, '',''), '''') AS allowed_mime_types FROM storage.buckets WHERE id = ''classio-learning''',
        false, false, ''
      )
      ELSE NULL
    END AS bucket_xml
),

-- Actual catalog objects
actual_tables AS (
  SELECT
    n.nspname AS schema_name,
    c.relname AS table_name,
    c.relkind,
    c.relrowsecurity AS rls_enabled,
    c.relforcerowsecurity AS rls_forced,
    (SELECT count(*) FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped) AS col_count,
    (SELECT count(*) FROM pg_policy pol WHERE pol.polrelid = c.oid) AS policy_count,
    has_table_privilege('anon', c.oid, 'SELECT') AS anon_select,
    has_table_privilege('authenticated', c.oid, 'SELECT') AS auth_select,
    has_table_privilege('authenticated', c.oid, 'INSERT') AS auth_insert,
    has_table_privilege('authenticated', c.oid, 'UPDATE') AS auth_update,
    has_table_privilege('authenticated', c.oid, 'DELETE') AS auth_delete
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind IN ('r', 'p', 'v', 'm')
    AND n.nspname IN ('public', 'staff_activation', 'staff_recovery')
),
actual_columns AS (
  SELECT
    n.nspname AS schema_name,
    c.relname AS table_name,
    a.attname AS column_name,
    lower(pg_catalog.format_type(a.atttypid, a.atttypmod)) AS data_type
  FROM pg_attribute a
  JOIN pg_class c ON c.oid = a.attrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE a.attnum > 0
    AND NOT a.attisdropped
    AND c.relkind IN ('r', 'p')
    AND n.nspname IN ('public', 'staff_activation', 'staff_recovery')
),
actual_routines AS (
  SELECT
    n.nspname AS schema_name,
    p.proname AS routine_name,
    lower(replace(pg_catalog.pg_get_function_identity_arguments(p.oid), 'public.', '')) AS arg_types,
    lower(pg_catalog.pg_get_function_result(p.oid)) AS return_type,
    p.prosecdef AS secdef,
    coalesce(array_to_string(p.proconfig, '; '), '') AS proconfig,
    pg_get_userbyid(p.proowner) AS owner_name,
    has_function_privilege('public', p.oid, 'EXECUTE') AS public_exec,
    has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
    has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec,
    has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_exec
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname IN ('public', 'staff_activation', 'staff_recovery')
    AND p.prokind = 'f'
),
arg_norm_routines AS (
  SELECT
    ar.*,
    lower(replace(pg_catalog.oidvectortypes(p.proargtypes), 'public.', '')) AS norm_args
  FROM actual_routines ar
  JOIN pg_namespace n ON n.nspname = ar.schema_name
  JOIN pg_proc p ON p.pronamespace = n.oid
    AND p.proname = ar.routine_name
    AND lower(replace(pg_catalog.pg_get_function_identity_arguments(p.oid), 'public.', '')) = ar.arg_types
    AND p.prokind = 'f'
),

-- Assemble unified structured audit rows
audit_rows AS (
  -- 1. Metadata & limitation banner
  SELECT
    10 AS sort_order,
    'meta'::text AS section,
    'audit'::text AS object_schema,
    'baseline'::text AS object_name,
    '18 migrations / 43 tables / 109 routines'::text AS expected,
    'pg_version=' || current_setting('server_version') || '; read_only=' || current_setting('transaction_read_only') AS actual,
    'info'::text AS status,
    'Catalog presence does not verify runtime authorization, Auth/SMTP, or managed Storage access.'::text AS detail

  UNION ALL
  SELECT
    11, 'meta', 'runtime', 'authorization_verification',
    'real_role_tests_required', 'not_executed_by_catalog_audit', 'pending_runtime',
    'Run synthetic multi-school role tests and SQL suites 01-19 (except live plan 03) separately.'

  -- 2. Summary rollups
  UNION ALL
  SELECT
    20, 'summary', 'supabase_migrations', 'migration_ledger_coverage',
    (SELECT count(*)::text FROM expected_migrations),
    CASE
      WHEN NOT (SELECT ledger_exists FROM ledger_probe) THEN 'ledger_missing'
      ELSE (SELECT count(*)::text FROM expected_migrations em JOIN observed_ledger ol ON ol.version = em.version)
    END,
    CASE
      WHEN NOT (SELECT ledger_exists FROM ledger_probe) THEN 'missing'
      WHEN (SELECT count(*) FROM expected_migrations em JOIN observed_ledger ol ON ol.version = em.version) = (SELECT count(*) FROM expected_migrations) THEN 'ok'
      ELSE 'mismatch'
    END,
    'Expected active migration versions recorded in supabase_migrations.schema_migrations.'

  UNION ALL
  SELECT
    21, 'summary', 'catalog', 'expected_tables_present',
    (SELECT count(*)::text FROM expected_tables),
    (SELECT count(*)::text FROM expected_tables et JOIN actual_tables at ON at.schema_name = et.schema_name AND at.table_name = et.table_name AND at.relkind IN ('r','p')),
    CASE
      WHEN (SELECT count(*) FROM expected_tables et JOIN actual_tables at ON at.schema_name = et.schema_name AND at.table_name = et.table_name AND at.relkind IN ('r','p')) = (SELECT count(*) FROM expected_tables) THEN 'ok'
      ELSE 'missing'
    END,
    'Count of expected shared tables present across public, staff_activation, and staff_recovery.'

  UNION ALL
  SELECT
    22, 'summary', 'catalog', 'expected_routines_present',
    (SELECT count(*)::text FROM expected_routines),
    (SELECT count(*)::text FROM expected_routines er WHERE EXISTS (
      SELECT 1 FROM arg_norm_routines ar
      WHERE ar.schema_name = er.schema_name AND ar.routine_name = er.routine_name AND ar.norm_args = er.arg_types
    )),
    CASE
      WHEN (SELECT count(*) FROM expected_routines er WHERE EXISTS (
        SELECT 1 FROM arg_norm_routines ar
        WHERE ar.schema_name = er.schema_name AND ar.routine_name = er.routine_name AND ar.norm_args = er.arg_types
      )) = (SELECT count(*) FROM expected_routines) THEN 'ok'
      ELSE 'missing'
    END,
    'Count of expected shared function signatures matched by schema, name, and normalized argument types.'

  -- 3. Migration ledger rows (per version)
  UNION ALL
  SELECT
    30, 'migration_ledger', 'supabase_migrations', em.version,
    'present',
    CASE
      WHEN NOT (SELECT ledger_exists FROM ledger_probe) THEN 'ledger_missing'
      WHEN EXISTS (SELECT 1 FROM observed_ledger ol WHERE ol.version = em.version) THEN 'present'
      ELSE 'absent'
    END,
    CASE
      WHEN NOT (SELECT ledger_exists FROM ledger_probe) THEN 'missing'
      WHEN EXISTS (SELECT 1 FROM observed_ledger ol WHERE ol.version = em.version) THEN 'ok'
      ELSE 'mismatch'
    END,
    em.filename
  FROM expected_migrations em

  -- 4. Unexpected numeric ledger versions
  UNION ALL
  SELECT
    35, 'migration_ledger', 'supabase_migrations', ol.version,
    'not_in_web_chain', 'present_in_ledger', 'unexpected',
    'Version exists in readable ledger but is not in the 18-migration Web baseline.'
  FROM observed_ledger ol
  WHERE NOT EXISTS (SELECT 1 FROM expected_migrations em WHERE em.version = ol.version)

  -- 5. Expected tables & RLS status
  UNION ALL
  SELECT
    40, 'table_shape', et.schema_name, et.table_name,
    'table; cols~' || et.expected_col_count,
    CASE WHEN at.table_name IS NULL THEN 'missing' ELSE 'table; cols=' || at.col_count END,
    CASE WHEN at.table_name IS NULL THEN 'missing' ELSE 'ok' END,
    CASE WHEN at.table_name IS NULL THEN 'Expected shared table not found.'
         ELSE 'rls_enabled=' || at.rls_enabled || '; policies=' || at.policy_count || '; auth_select=' || at.auth_select || '; anon_select=' || at.anon_select END
  FROM expected_tables et
  LEFT JOIN actual_tables at
    ON at.schema_name = et.schema_name AND at.table_name = et.table_name AND at.relkind IN ('r','p')

  -- 6. RLS check for tables expecting RLS
  UNION ALL
  SELECT
    45, 'rls_status', et.schema_name, et.table_name,
    'rls=true',
    CASE WHEN at.table_name IS NULL THEN 'missing' ELSE 'rls=' || at.rls_enabled END,
    CASE WHEN at.table_name IS NULL THEN 'missing'
         WHEN at.rls_enabled THEN 'ok'
         ELSE 'mismatch' END,
    'policies=' || coalesce(at.policy_count, 0) || '; forced=' || coalesce(at.rls_forced::text, 'n/a')
  FROM expected_tables et
  LEFT JOIN actual_tables at
    ON at.schema_name = et.schema_name AND at.table_name = et.table_name AND at.relkind IN ('r','p')
  WHERE et.expect_rls = true
    AND (at.table_name IS NULL OR NOT at.rls_enabled OR at.policy_count = 0)

  -- 7. Missing or type-drifted expected columns
  UNION ALL
  SELECT
    50, 'column_drift', ec.schema_name, ec.table_name || '.' || ec.column_name,
    ec.expected_type,
    coalesce(ac.data_type, 'missing'),
    CASE
      WHEN ac.column_name IS NULL THEN 'missing'
      ELSE 'mismatch'
    END,
    'Column absent or type differs from migration baseline (check aliases such as timestamptz/varchar).'
  FROM expected_columns ec
  LEFT JOIN actual_columns ac
    ON ac.schema_name = ec.schema_name AND ac.table_name = ec.table_name AND ac.column_name = ec.column_name
  WHERE ac.column_name IS NULL
     OR replace(ac.data_type, 'character varying', 'varchar') <> replace(ec.expected_type, 'character varying', 'varchar')

  -- 8. Expected routine signatures & return types
  UNION ALL
  SELECT
    60, 'routine_signature', er.schema_name, er.routine_name || '(' || er.arg_types || ')',
    er.expected_return,
    coalesce(ar.return_type, 'missing'),
    CASE
      WHEN ar.routine_name IS NULL THEN 'missing'
      WHEN er.expected_return LIKE 'table%' AND ar.return_type LIKE 'table%' THEN 'ok'
      WHEN er.expected_return LIKE 'setof%' AND ar.return_type LIKE 'table%' THEN 'ok'
      WHEN ar.return_type = er.expected_return THEN 'ok'
      ELSE 'mismatch'
    END,
    CASE WHEN ar.routine_name IS NULL THEN 'Expected signature not found.'
         ELSE 'secdef=' || ar.secdef || '; config=' || coalesce(nullif(ar.proconfig,''), 'none') || '; owner=' || ar.owner_name END
  FROM expected_routines er
  LEFT JOIN arg_norm_routines ar
    ON ar.schema_name = er.schema_name AND ar.routine_name = er.routine_name AND ar.norm_args = er.arg_types

  -- 9. SECURITY DEFINER / search_path / PUBLIC EXECUTE anomalies on shared routines
  UNION ALL
  SELECT
    65, 'function_security', ar.schema_name, ar.routine_name || '(' || ar.norm_args || ')',
    'secdef=' || er.expect_secdef || '; pinned_search_path=' || er.expect_secdef,
    'secdef=' || ar.secdef || '; config=' || coalesce(nullif(ar.proconfig,''), 'none'),
    CASE
      WHEN ar.secdef <> er.expect_secdef THEN 'mismatch'
      WHEN ar.secdef AND ar.proconfig NOT LIKE '%search_path%' THEN 'mismatch'
      WHEN ar.public_exec AND ar.schema_name = 'public' AND ar.routine_name NOT IN ('is_staff_only_pilot_mode') THEN 'warning'
      ELSE 'ok'
    END,
    'public_exec=' || ar.public_exec || '; anon_exec=' || ar.anon_exec || '; auth_exec=' || ar.auth_exec || '; service_exec=' || ar.service_exec
  FROM expected_routines er
  JOIN arg_norm_routines ar
    ON ar.schema_name = er.schema_name AND ar.routine_name = er.routine_name AND ar.norm_args = er.arg_types
  WHERE ar.secdef <> er.expect_secdef
     OR (ar.secdef AND ar.proconfig NOT LIKE '%search_path%')
     OR (ar.public_exec AND ar.schema_name IN ('staff_activation','staff_recovery'))
     OR (ar.anon_exec AND ar.schema_name IN ('staff_activation','staff_recovery'))

  -- 10. Policies on expected tables (catalog presence only)
  UNION ALL
  SELECT
    70, 'policy', n.nspname, c.relname || '::' || pol.polname,
    'catalog_policy',
    pol.polcmd::text || '; permissive=' || pol.polpermissive,
    'info',
    'roles=' || coalesce((SELECT string_agg(CASE WHEN r = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(r) END, ',') FROM unnest(pol.polroles) r), 'none')
  FROM pg_policy pol
  JOIN pg_class c ON c.oid = pol.polrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname IN ('public', 'staff_activation', 'staff_recovery')

  -- 11. Mobile compatibility watchlist (relations & RPCs)
  UNION ALL
  SELECT
    80, 'compatibility_object', mw.schema_name, mw.object_name,
    mw.category,
    CASE
      WHEN mw.category = 'compat_relation' THEN
        coalesce((SELECT at.relkind::text || '; auth_select=' || at.auth_select || '; anon_select=' || at.anon_select
                  FROM actual_tables at WHERE at.schema_name = mw.schema_name AND at.table_name = mw.object_name LIMIT 1), 'absent')
      ELSE
        coalesce((SELECT 'secdef=' || ar.secdef || '; public_exec=' || ar.public_exec || '; anon_exec=' || ar.anon_exec || '; auth_exec=' || ar.auth_exec
                  FROM actual_routines ar WHERE ar.schema_name = mw.schema_name AND ar.routine_name = mw.object_name LIMIT 1), 'absent')
    END,
    CASE
      WHEN mw.category = 'compat_rpc' AND EXISTS (
        SELECT 1 FROM actual_routines ar WHERE ar.schema_name = mw.schema_name AND ar.routine_name = mw.object_name AND (ar.public_exec OR ar.anon_exec)
      ) THEN 'warning'
      WHEN mw.category = 'compat_rpc' AND EXISTS (
        SELECT 1 FROM actual_routines ar WHERE ar.schema_name = mw.schema_name AND ar.routine_name = mw.object_name
      ) THEN 'info'
      WHEN mw.category = 'compat_relation' AND EXISTS (
        SELECT 1 FROM actual_tables at WHERE at.schema_name = mw.schema_name AND at.table_name = mw.object_name AND NOT at.auth_select
      ) THEN 'warning'
      ELSE 'info'
    END,
    CASE
      WHEN mw.category = 'missing_mobile_contract' THEN 'Documented replacement required; do not add ad-hoc wrappers without Web approval.'
      WHEN mw.category = 'compat_rpc' THEN 'Review SECURITY DEFINER body and PUBLIC/anon EXECUTE grants before retention or retirement.'
      ELSE 'Check effective SELECT/write grants and policy definitions before enabling mobile reads.'
    END
  FROM mobile_watchlist mw

  -- 12. Staff-only pilot setting (reads table directly, never invokes routine)
  UNION ALL
  SELECT
    85, 'pilot_setting', 'public', 'deployment_settings',
    'staff_only_pilot=true for staff-only pilot',
    CASE
      WHEN NOT (SELECT table_exists FROM pilot_probe) THEN 'table_missing'
      WHEN (SELECT pilot_xml FROM pilot_probe) IS NULL
        OR (xpath('/table/row/bool_value/text()', (SELECT pilot_xml FROM pilot_probe)))[1] IS NULL THEN 'key_missing'
      ELSE 'staff_only_pilot=' || (xpath('/table/row/bool_value/text()', (SELECT pilot_xml FROM pilot_probe)))[1]::text
        || '; updated_at=' || coalesce((xpath('/table/row/updated_at/text()', (SELECT pilot_xml FROM pilot_probe)))[1]::text, 'n/a')
    END,
    CASE WHEN NOT (SELECT table_exists FROM pilot_probe) THEN 'missing' ELSE 'info' END,
    'Read directly from public.deployment_settings without invoking is_staff_only_pilot_mode(). Migration default is ON.'

  -- 13. Private Storage bucket metadata
  UNION ALL
  SELECT
    90, 'storage_bucket', 'storage', 'classio-learning',
    'public=false; limit=26214400; mime=application/pdf,video/mp4,video/webm',
    CASE
      WHEN NOT (SELECT table_exists FROM bucket_probe) THEN 'storage_schema_missing'
      WHEN (SELECT bucket_xml FROM bucket_probe) IS NULL
        OR (xpath('/table/row/id/text()', (SELECT bucket_xml FROM bucket_probe)))[1] IS NULL THEN 'bucket_missing'
      ELSE 'public=' || coalesce((xpath('/table/row/is_public/text()', (SELECT bucket_xml FROM bucket_probe)))[1]::text, '?')
        || '; limit=' || coalesce((xpath('/table/row/file_size_limit/text()', (SELECT bucket_xml FROM bucket_probe)))[1]::text, '?')
        || '; mime=' || coalesce((xpath('/table/row/allowed_mime_types/text()', (SELECT bucket_xml FROM bucket_probe)))[1]::text, '?')
    END,
    CASE
      WHEN NOT (SELECT table_exists FROM bucket_probe) THEN 'missing'
      WHEN (SELECT bucket_xml FROM bucket_probe) IS NULL
        OR (xpath('/table/row/id/text()', (SELECT bucket_xml FROM bucket_probe)))[1] IS NULL THEN 'missing'
      WHEN (xpath('/table/row/is_public/text()', (SELECT bucket_xml FROM bucket_probe)))[1]::text = 'false' THEN 'ok'
      ELSE 'mismatch'
    END,
    'Bucket metadata only; upload finalization, signed download, and revocation require runtime verification.'

  -- 14. Storage policies on storage.objects (metadata only)
  UNION ALL
  SELECT
    91, 'storage_policy', 'storage', 'objects::' || pol.polname,
    'private_bucket_policy',
    pol.polcmd::text || '; permissive=' || pol.polpermissive,
    'info',
    'roles=' || coalesce((SELECT string_agg(CASE WHEN r = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(r) END, ',') FROM unnest(pol.polroles) r), 'none')
  FROM pg_policy pol
  JOIN pg_class c ON c.oid = pol.polrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'storage' AND c.relname = 'objects'

  -- 15. Unexpected tables/views not in baseline or mobile watchlist
  UNION ALL
  SELECT
    95, 'unexpected_object', at.schema_name, at.table_name,
    'not_in_baseline', 'relkind=' || at.relkind::text || '; auth_select=' || at.auth_select, 'unexpected',
    'Verify provenance and owner before altering or removing.'
  FROM actual_tables at
  WHERE NOT EXISTS (
    SELECT 1 FROM expected_tables et WHERE et.schema_name = at.schema_name AND et.table_name = at.table_name
  )
  AND NOT EXISTS (
    SELECT 1 FROM mobile_watchlist mw WHERE mw.schema_name = at.schema_name AND mw.object_name = at.table_name AND mw.category = 'compat_relation'
  )

  -- 16. Unexpected routines not in baseline or mobile watchlist
  UNION ALL
  SELECT
    96, 'unexpected_object', ar.schema_name, ar.routine_name || '(' || ar.norm_args || ')',
    'not_in_baseline', 'secdef=' || ar.secdef || '; public_exec=' || ar.public_exec || '; returns=' || ar.return_type, 'unexpected',
    'Owner=' || ar.owner_name || '. Verify provenance (e.g., Supabase event trigger helper rls_auto_enable).'
  FROM arg_norm_routines ar
  WHERE NOT EXISTS (
    SELECT 1 FROM expected_routines er
    WHERE er.schema_name = ar.schema_name AND er.routine_name = ar.routine_name AND ar.norm_args = er.arg_types
  )
  AND NOT EXISTS (
    SELECT 1 FROM mobile_watchlist mw WHERE mw.schema_name = ar.schema_name AND mw.object_name = ar.routine_name
  )
)
SELECT section, object_schema, object_name, expected, actual, status, detail
FROM audit_rows
ORDER BY sort_order, object_schema, object_name;

ROLLBACK;
