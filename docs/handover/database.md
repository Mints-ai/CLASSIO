# Supabase database schema

CLASSIO owns the shared schema for web and mobile. This reference describes the **14 application tables declared in the active migration chain**. The linked SQL is the canonical DDL for types, constraints, indexes, default values, trigger code and grants. Hosted catalog and migration history were outside the handover review.

| Migration | Scope |
| --- | --- |
| [202612020001](../../supabase/migrations/202612020001_core_schools_staff_academics.sql) | `pgcrypto`, schools, profiles, staff, academic years, classes, assignments, students, enrollments, bootstrap and staff authorization |
| [202612020002](../../supabase/migrations/202612020002_families_guardians_links_invitations.sql) | Families, contacts, child links, invitations, devices, lifecycle triggers and family authorization |
| [202612020003](../../supabase/migrations/202612020003_invitation_redemption_and_device_rpcs.sql) | Recipient-bound invitation redemption and authorized lifecycle RPCs |

## Entity relationship diagram

```mermaid
erDiagram
    AUTH_USERS ||--o| USER_PROFILES : "has a CLASSIO profile"
    SCHOOLS ||--o{ USER_PROFILES : scopes
    SCHOOLS ||--o{ SCHOOL_STAFF : employs
    USER_PROFILES o|--o| SCHOOL_STAFF : "sign-in identity"
    SCHOOLS ||--o{ ACADEMIC_YEARS : defines
    ACADEMIC_YEARS ||--o{ CLASSES : groups
    SCHOOL_STAFF ||--o{ TEACHER_CLASS_ASSIGNMENTS : teaches
    CLASSES ||--o{ TEACHER_CLASS_ASSIGNMENTS : schedules
    SCHOOLS ||--o{ STUDENTS : registers
    STUDENTS ||--o{ STUDENT_ENROLLMENTS : enrolls
    CLASSES ||--o{ STUDENT_ENROLLMENTS : places
    SCHOOLS ||--o{ FAMILIES : scopes
    USER_PROFILES o|--o| FAMILIES : "bound family login"
    FAMILIES ||--o{ FAMILY_GUARDIANS : lists
    FAMILIES ||--o{ FAMILY_STUDENT_LINKS : authorizes
    STUDENTS ||--o{ FAMILY_STUDENT_LINKS : links
    STUDENTS ||--o{ STUDENT_GUARDIAN_LINKS : "identifies child"
    FAMILY_GUARDIANS ||--o{ STUDENT_GUARDIAN_LINKS : "identifies contact"
    FAMILIES ||--o{ FAMILY_INVITATIONS : receives
    FAMILY_STUDENT_LINKS ||--o{ FAMILY_INVITATIONS : targets
    FAMILIES ||--o{ FAMILY_DEVICES : registers
    USER_PROFILES ||--o{ FAMILY_DEVICES : owns
```

The diagram shows record ownership and primary relationships. The catalogue includes the additional tenant-aware keys and actor references. `AUTH_USERS` represents Supabase-managed `auth.users`. The other entities belong to `public`.

## Complete column catalogue

Unmarked columns are required. `?` marks nullable columns. IDs and foreign-key columns are UUIDs. Each table has an `id` UUID primary key defaulting to `gen_random_uuid()`, except `user_profiles.id`, which references `auth.users.id`. Fields ending in `_at` are `timestamptz`, except enrollment dates `enrolled_at` and `ended_at`, which are `date`. `created_at` and `updated_at` default to `now()` wherever present. Identifiers, statuses, role labels and descriptive strings are `text`. Boolean fields are explicitly noted below.

### Schools, identity and academics

| Table | Columns other than `id` | Relationships and constraints |
| --- | --- | --- |
| `schools` | `code`, `name`, `status`, `created_at`, `updated_at` | Unique code. Status `active` default, `suspended`, or `archived`. |
| `user_profiles` | `school_id`, `role`, `full_name`, `email?`, `phone?`, `status`, `created_at`, `updated_at` | One row per Auth user, with cascade from Auth. School delete restricted. Roles `school_admin`, `teacher`, `family`. Status `active` default, `invited`, or `disabled`. Unique tenant keys `(school_id,id)` and `(school_id,id,role)`. |
| `school_staff` | `school_id`, `user_id?`, `staff_role`, `full_name`, `email`, `title`, `is_active` boolean, `created_at`, `updated_at` | Profile FK includes school, user and role. Both parent deletes restricted. Roles `school_admin` or `teacher`. Globally unique linked user, tenant-unique email and tenant keys for staff ID and user ID. Title defaults to empty, active defaults to true. |
| `academic_years` | `school_id`, `name`, `start_date` date, `end_date` date, `is_current` boolean, `created_at` | School delete restricted. End follows start. Tenant-unique ID and name. At most one current year per school. Current defaults to false. |
| `classes` | `school_id`, `academic_year_id`, `grade_code`, `name`, `subject_focus`, `created_at` | Tenant-aware year FK with restricted delete. Tenant-unique ID and unique `(school_id,academic_year_id,id)`. Grade code unique per school/year. Subject focus defaults to empty. |
| `teacher_class_assignments` | `school_id`, `academic_year_id`, `class_id`, `staff_id`, `is_primary` boolean, `assigned_at` | Same-school year/class and staff FKs cascade. Unique school/class/staff tuple. Insert/update trigger requires an active teacher staff row. Primary defaults to false and timestamp defaults to now. The schema allows multiple primary teachers per class. |
| `students` | `school_id`, `admission_code`, `full_name`, `date_of_birth?` date, `status`, `created_at`, `updated_at` | Tenant-unique ID and admission code. School delete restricted. Status `active` default, `inactive`, `graduated`, or `transferred`. Permanent pupil record without a login binding. |
| `student_enrollments` | `school_id`, `student_id`, `academic_year_id`, `class_id`, `roll_number`, `status`, `enrolled_at`, `ended_at?`, `created_at`, `updated_at` | Same-school pupil and year/class FKs restrict deletion. Tenant-unique ID, unique roll number per school/year/class, at most one active enrollment per pupil/year. Status `active` default, `promoted`, `completed`, or `withdrawn`. Starts on current date by default. End cannot precede start. |

### Family accounts, contacts and devices

| Table | Columns other than `id` | Relationships and constraints |
| --- | --- | --- |
| `families` | `school_id`, `family_code`, `family_name`, `status`, `auth_user_id?`, `activated_at?`, `created_by?`, `created_at`, `updated_at` | Same-school profile FKs for bound user and creator. Parent deletes restricted. Unique tenant ID, code and bound user. Auth user binding is globally unique. `pending` default requires no binding or activation timestamp. `active` requires both. Other statuses are `suspended` and `archived`. |
| `family_guardians` | `school_id`, `family_id`, `relationship`, `full_name`, `phone?`, `email?`, `is_primary_contact` boolean, `receives_notices` boolean, `consent_photos` boolean, `consent_recorded_at?`, `created_at`, `updated_at` | Same-school family FK cascades. Unique `(school_id,id)` and `(school_id,family_id,id)`. Relationship `father`, `mother`, `guardian`, or `other`. Primary and photo consent default false. Notice preference defaults true. |
| `family_student_links` | `school_id`, `family_id`, `student_id`, `relationship_note`, `status`, `verified_by?`, `verified_at?`, `revoked_by?`, `revoked_at?`, `revocation_reason?`, `created_at`, `updated_at` | Same-school family/student parents cascade. Actor references to profiles restrict deletion. Tenant ID and family-scoped ID are unique. One pending or verified link per school/family/pupil. Status starts `pending`. Verification and revocation require corresponding actors and timestamps. Note defaults to empty. |
| `student_guardian_links` | `school_id`, `student_id`, `family_id`, `guardian_id`, `contact_role`, `notes`, `created_at` | Student and composite family/guardian parents cascade. Unique school/student/guardian/contact-role tuple. Trigger requires a matching pending or verified family/student link. Contact roles `primary` default, `emergency`, `pickup`, `custody_restricted`, or `other`. Notes default to empty. |
| `family_invitations` | `school_id`, `family_id`, `family_student_link_id`, `recipient_channel`, `recipient_email?`, `recipient_phone?`, `token_hash`, `status`, `invited_by`, `expires_at`, `accepted_at?`, `accepted_by_user_id?`, `revoked_by?`, `revoked_at?`, `created_at` | Family parent cascades. Same-school family/child-link and actor FKs restrict deletion. Unique 64-character lowercase SHA-256 hex hash. Channel `email` or `phone` requires a corresponding recipient. Status `pending` default, `accepted`, `revoked`, or `expired`. One pending row per family, even when its expiry time has passed. Expiry follows creation. Lifecycle metadata checks apply to pending, accepted and revoked rows. |
| `family_devices` | `school_id`, `family_id`, `auth_user_id`, `device_identifier`, `device_name`, `platform`, `push_token?`, `session_id?`, `revoked_at?`, `revoked_by?`, `revoked_reason?`, `last_active_at`, `created_at` | Family and same-school owning profile FKs cascade. Revoker profile delete restricted. Unique school/family/device identifier. Platform `ios`, `android`, or `web`. Last active defaults to now. Session ID currently has no enforced Auth session binding. |

Supporting indexes cover school and role, active staff, teacher assignment lookups, class enrollment status, family status, guardians by family, and family links by student and status. Partial unique indexes enforce the current year, active enrollment, live family/student link and pending invitation rules above. Profile, family, link, invitation and device triggers constrain sensitive writes and lifecycle transitions. Revoking a family/student link removes matching child-contact associations and revokes pending invitations tied to that link.

## Other SQL in the repository

- [Deferred operations draft](../../supabase/drafts/deferred_operations_messaging_storage.sql) contains commented definitions for posts, homework progress, notice receipts, family notification settings and messaging. Private object storage and file policies remain future work.
- [Legacy guardian-centric baseline](../migration-baseline/0001_classio_parent_schema.sql) and [conditional bridge](../../supabase/legacy-bridge/0000_legacy_to_family_bridge.sql) are historical migration material. A known legacy deployment needs a separate review and backup before using a bridge.
- [Local demo schema](../../Classio-Next/database/schema.sql) defines `classio_demo_sessions(id,snapshot,revision,updated_at)` and `classio_demo_files(demo_id,file_id,mime_type,content,updated_at)`. These are prototype stores outside the Supabase migration chain.
- Operational attendance, timetable, observations, reporting, ledger and transport tables are future work. Supabase-managed schemas and private Auth tables are owned by the platform.
