# CLASSIO — Phase 1.1: Hardened Database Foundation & Migration Architecture

## 1. Authoritative Backend Ownership & Mobile Integration Contract

- **Authoritative Directory**: `CLASSIO/supabase/` is the authoritative backend migration directory for both the CLASSIO web application and the future mobile application (`CLASSIOMOBAPP`).
- **Active vs. Deferred Separation**:
  - Active Phase 1 migrations live in `supabase/migrations/` (`202612020001`–`202612020003`).
  - Operational features (`posts`, `homework_progress`, `notice_reads`, `family_notification_settings`, `message_threads`, `thread_participants`, `thread_messages`, and `storage.objects`) are preserved as a non-executable draft in `supabase/drafts/deferred_operations_messaging_storage.sql` until Phase 8.
- **Future Mobile Integration Contract**:
  - Mobile authenticates family accounts via Supabase Auth passwordless OTP and calls `public.redeem_family_invitation(p_token_hash)`.
  - Device registration (`family_devices`), push token clearing (`clear_family_device_push_token`), and device revocation (`revoke_family_device`) are separated from Supabase Auth session termination (which will bind to `session_id` / `auth.sessions` in Phase 3/6).

## 2. Active Migration Sequence

1. `supabase/migrations/202612020001_core_schools_staff_academics.sql`
   - `schools`, `user_profiles`, `school_staff` (with composite FK `(school_id, user_id, staff_role) -> user_profiles(school_id, id, role)`), `academic_years`, `classes`, `teacher_class_assignments` (with active-teacher trigger), `students` (permanent identity; no `family_id`), `student_enrollments`.
   - Enforces active `schools.status = 'active'` and admin `aal2` MFA (`has_admin_mfa()`) across authorization helpers.
   - Non-bypassable immutability trigger (`current_user in ('authenticated', 'anon')`) on `user_profiles`.
2. `supabase/migrations/202612020002_families_guardians_links_invitations.sql`
   - `families` (`auth_user_id` globally unique), `family_guardians` (non-login contacts), `family_student_links` (`pending | verified | revoked` with revocation cleanup trigger), `student_guardian_links` (consistency trigger + privacy-scoped RLS requiring `family_id = current_active_family_id()`), `family_invitations` (SHA-256 `token_hash`, recipient-bound), `family_devices`.
   - Non-bypassable immutability triggers on `families` and `family_devices`.
3. `supabase/migrations/202612020003_invitation_redemption_and_device_rpcs.sql`
   - `redeem_family_invitation(p_token_hash)`: locks invitation, family, and intended `family_student_links` (`FOR UPDATE`), verifies active school, active admin issuer, confirmed `auth.users` email/phone, checks affected row counts, and atomically activates family + link. Rejects expired invitations without a rolled-back pre-exception update.
   - `clear_family_device_push_token`, `revoke_family_device`, and `admin_set_family_status`.

## 3. Supabase Cloud Configuration & Migration History

- `supabase/config.toml` is a local reference file only and **does not** configure hosted Supabase Cloud.
- **Hosted Project Settings (Phase 2)**:
  - API: Expose `public` and `storage` schemas only.
  - Auth: Disable public signups (`enable_signup = false`), disable anonymous sign-ins, enable passwordless Email/Phone OTP for invited families, and enforce TOTP MFA (`aal2`) for school administrators.
- **Migration History Tracking**:
  - When applying migrations via `supabase db push` (Supabase CLI linked to the Cloud project), Supabase automatically records applied timestamps in `supabase_migrations.schema_migrations`.
  - If applying manually via the Supabase SQL Editor, track the applied migration filenames externally or use `supabase migration repair` after linking rather than manually fabricating `schema_migrations` rows.
