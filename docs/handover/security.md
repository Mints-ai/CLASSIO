# Authentication, authorization and RPCs

This reference describes the accepted Phase 3.3 snapshot. Review the newer remote family and operational paths separately against these authorization boundaries. [Closeout and remote review](phase33-closeout.md)

## Web identity and MFA

1. [Login](../../Classio-Next/app/login-view.tsx) calls Supabase Auth password sign-in. The selected teacher or administrator tab is a presentation choice. Server resolution determines the authorized role.
2. The [Next.js proxy](../../Classio-Next/proxy.ts) delegates to the [Supabase cookie proxy](../../Classio-Next/lib/supabase/proxy.ts). The proxy checks the auth mode, denies demo APIs in Supabase mode, verifies claims, propagates refreshed cookies and sets private no-store response headers. The demo API handlers have their own explicit mode checks.
3. The [staff resolver](../../Classio-Next/lib/auth/server-auth.ts) verifies the user with Auth, loads their profile and matching staff/school rows, and checks active states and role agreement. Temporary upstream errors have a service-unavailable path. The role pages redirect based on the resolved identity. The family role is deferred.
4. An AAL1 school administrator goes to [MFA](../../Classio-Next/app/mfa/mfa-client.tsx). The client challenges a verified TOTP factor or enrolls a new one. It removes abandoned unverified TOTP factors when initializing enrollment without a verified factor. After verification, it refreshes the session. The resolver requires AAL2 and confirms authorization with the database `is_school_admin` RPC. The database checks `aal2` independently of the UI, so hosted factor settings are part of enforcing the TOTP requirement.
5. [The Auth callback](../../Classio-Next/app/auth/callback/route.ts) exchanges a code for a session and uses an internal redirect allowlist. [Logout](../../Classio-Next/lib/auth/logout-handler.ts) is a same-origin POST and returns `503` on server-side Auth sign-out failure. The live shell and MFA client use a [shared logout action](../../Classio-Next/lib/auth/client-logout.ts) that confirms server success or checks the browser SDK fallback. It navigates to a fresh login page on success and leaves the screen retryable on dual failure. [Validation checkpoint](validation.md)

The public configuration is a project URL and publishable key. SSR and browser clients carry the authenticated user session. Platform login state is independent of the demo role stored in the browser. Treat cookies, bearer tokens, TOTP QR images and factor secrets as credentials.

## Row-level security and effective table grants

The matrix combines table and column grants with RLS. **AAL2 admin** means an active school admin profile and linked active staff record within the target active school. **Teacher** operational rows require active school, active profile, active staff and an authorized assignment. **Family** means the bound, active family in an active school with an active family profile. Household child reads require a verified relationship. Anonymous clients have no granted application-table access in the active migrations. A valid user token alone does not authorize access to arbitrary records.

| Table | AAL2 admin | Admin AAL1 | Teacher | Family |
| --- | --- | --- | --- | --- |
| `schools` | Read own active school | Same bootstrap read | Same member read | Same member read |
| `user_profiles` | Read school profiles. Update own `full_name` and `phone` while own profile is active | Read own. Same self update | Read own. Same self update | Read own. Same self update |
| `school_staff` | Read, insert and update within school | Read own linked staff row for an active school/profile | Read own linked staff row for an active school/profile | None |
| `academic_years` | Read, insert and update in school | Read own school years | Read own school years | Read own school years |
| `classes` | Read, insert and update in school | None | Read assigned classes | None |
| `teacher_class_assignments` | Read, insert and delete in school | None | Read own active staff assignments | None |
| `students` | Read, insert and update in school | None | Read pupils with an active enrollment in an assigned class | Read verified linked pupils |
| `student_enrollments` | Read, insert and update in school | None | Read rows in assigned classes, including historical rows if the assignment remains | Read enrollments for verified linked pupils |
| `families` | Read in school. Insert supplied ID, school, code and name. Update only code and name directly | None | None | Read own active family |
| `family_guardians` | Read, insert, update and delete in school | None | Read eligible contacts through the direct row policy. A narrower projection RPC also exists | Read own family contacts |
| `family_student_links` | Read in school. Insert IDs and relationship note. Update only relationship note directly | None | None | Read own verified links |
| `student_guardian_links` | Read, insert, update and delete in school | None | No direct reads. Use the contact RPC | Read own family rows for verified children, including current `notes` and `contact_role` columns |
| `family_invitations` | Read and insert in school. Direct insert supplies the target, recipient, hash and expiry. Trigger assigns the inviter | None | None | None. Redemption uses an RPC |
| `family_devices` | Read in school. Revocation uses an RPC | None | None | Read own devices, insert permitted registration fields and update own non-revoked device metadata |

Family device registration grants include ID, school, family, authenticated user, device identifier/name, platform and push token. Direct updates cover only device name, platform, push token and last-active timestamp. Family invite insert grants include ID, school, family, family/student-link ID, recipient details, hash and expiry. Lifecycle identities and status are controlled by SQL guards.

Own-profile read can survive profile disable or school suspension. Self profile updates check active profile status, independently of school or staff state. A disabled staff row can still leave own staff, school and academic-year metadata visible if school/profile remain active. Class, student, enrollment and family access are denied by the operational helpers. These distinctions were part of Stage D.

The [core policies](../../supabase/migrations/202612020001_core_schools_staff_academics.sql) and [family policies](../../supabase/migrations/202612020002_families_guardians_links_invitations.sql) are the sources of truth. Client view guards and parameter filters are additional checks. They do not substitute for RLS.

## RPC reference

The following `public` functions are executable by the authenticated role in the migration chain. Their implementation still checks calling identity and scope. Internal trigger functions support the tables and are outside the client RPC contract.

| RPC signature | Return | Purpose and caller |
| --- | --- | --- |
| `has_admin_mfa()` | boolean | Checks the caller JWT's AAL2 claim. Role and tenant checks are separate. |
| `current_user_school_id()` | UUID or null | Caller’s school with active profile and active school. Used for bootstrap and member metadata. |
| `current_user_role()` | text or null | Caller’s profile role with active profile and school. |
| `is_school_admin(p_school_id uuid)` | boolean | AAL2 and active matching administrator staff/profile within the target active school. |
| `is_assigned_teacher(p_school_id uuid, p_class_id uuid)` | boolean | Active teacher with the matching tenant/class assignment. Assignments do not expire automatically. |
| `is_teacher_for_student(p_school_id uuid, p_student_id uuid)` | boolean | Active enrollment in a class assigned to the caller. The helper does not enforce current-year or enrollment-date bounds. |
| `current_active_family_id()` | UUID or null | Bound family account with active family/profile/school. |
| `is_verified_family_for_student(p_school_id uuid, p_student_id uuid)` | boolean | Caller’s active family has a verified link to the target pupil. |
| `is_teacher_authorized_for_guardian(p_school_id uuid, p_family_id uuid, p_guardian_id uuid)` | boolean | Determines direct guardian-row eligibility via at least one verified pupil link and an active teacher assignment. Evaluates permitted contact roles and custody restrictions. |
| `get_teacher_student_contacts(p_school_id uuid, p_student_id uuid)` | rows | Assigned teacher projection of `guardian_id`, `full_name`, `relationship`, `phone`, `contact_role` and `is_primary_contact`. Requires active family and verified link. Omits safeguarding notes. |
| `redeem_family_invitation(p_token text)` | JSONB | Authenticated recipient redeems the original token. Checks confirmed email or phone, school and issuer state, pending family/link/invitation and expiry. Locks records and atomically binds the family, verifies the intended link and consumes the invite. Returns school, family and link IDs plus status. |
| `admin_set_family_status(p_family_id uuid, p_status text)` | void | AAL2 admin in the same school. Applies allowed transitions to active, suspended or archived. Pending activation requires redemption. |
| `admin_verify_family_student_link(p_link_id uuid)` | void | AAL2 admin verifies an additional pending child link for an active family. Records actor and time. |
| `admin_revoke_family_student_link(p_link_id uuid, p_reason text default 'Admin revoked')` | void | AAL2 admin revokes a pending or verified child link. Trigger cleans up child contact links and matching pending invitations. |
| `admin_revoke_family_invitation(p_invitation_id uuid)` | void | AAL2 admin revokes an own-school pending invitation. |
| `clear_family_device_push_token(p_device_id uuid)` | void | Authenticated owning user clears push token on a non-revoked device. |
| `revoke_family_device(p_device_id uuid, p_reason text default 'User revoked')` | void | Owning Auth user or same-school AAL2 admin records device revocation and clears the push token. Auth session revocation is a separate concern. |

[Lifecycle implementation](../../supabase/migrations/202612020003_invitation_redemption_and_device_rpcs.sql) uses SQLSTATE for diagnostics. T08 observed authenticated authorization denial as HTTP `403 / 42501` and the deliberate authorized pending-to-active guard as HTTP `500 / P0005`. Treat the exact SQLSTATE and the operation together when classifying errors. Avoid logging raw invitation or Auth material.
