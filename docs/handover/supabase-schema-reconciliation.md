# Shared Supabase schema reconciliation and release handover

## Scope and evidence

CLASSIO Web owns the shared Supabase migration chain. CLASSIOMOBAPP consumes the shared contract. Keep the mobile standalone migrations and compatibility SQL outside the shared apply path. Keep the Web [legacy bridge](../../supabase/legacy-bridge/0000_legacy_to_family_bridge.sql) outside automatic setup. A verified legacy deployment would need a separately approved data and recovery plan. [Team migration workflow](team-workflow.md)

| Evidence label | Meaning |
| --- | --- |
| **Catalog confirmed** | The operator's 313-row read-only export was checked against CLASSIO `1183695`. The 18 active migrations are unchanged at reviewed Web main `0e1e26e`. |
| **Deployment recorded** | An existing handover note describes an actual apply. This is evidence for the versions named in that note. |
| **Source confirmed** | The repository defines the behavior or caller at the reviewed revision. The mobile comparison is against main `0d75222`. |
| **Inferred or proposed** | The evidence supports an explanation or recommendation that still needs owner confirmation. |
| **Runtime pending** | Real-role behavior for the relevant target and build has yet to be verified or recorded here. |

The raw export stays outside Git. Keep operator evidence in the team's restricted handover location. Cite evidence identifiers, revisions, dates and outcomes here. Exclude tenant records, session material, linked-project metadata, private URLs and credentials from shared artifacts.

## Hosted catalog and migration history

- **Catalog confirmed.** The export matches 43 expected shared table shapes and 109 expected function signatures. It lists 14 compatibility relations (10 tables and four views), 26 absent mobile relation candidates, 13 compatibility functions and one unexpected routine, `rls_auto_enable()`. The last routine returns `event_trigger`. Verify its provenance separately with the project administrator. The shared migration chain declares no application views.
- **Catalog confirmed.** All 14 compatibility relations lack effective table-level `SELECT` for `authenticated`. Their presence alone does not make them readable. The four views use `security_invoker`. Policy definitions, relation and column privileges, and underlying table checks each matter.
- **Catalog confirmed.** All 13 compatibility functions are owned by `postgres`, are `SECURITY DEFINER`, use `search_path=public`, and grant `EXECUTE` to `PUBLIC`. The export shows effective execution for `anon`, `authenticated` and `service_role`. The export excludes routine bodies, so it cannot establish successful execution or the authorization applied inside a function.
- **Catalog confirmed.** The hosted pilot helper has the expected Boolean signature. The stored flag is `OFF` in the audited environment. The migration default is `ON`. The export did not invoke the helper. The `classio-learning` bucket is private, with a 25 MiB limit and PDF, MP4 and WebM allowed. The export lists three authenticated Storage object policies, but file access, upload finalization and revocation remain runtime checks.
- **Ledger discrepancy.** The ledger relation and its version column were readable. All 18 expected versions were absent, and the export returned no other matching numeric versions. The result covers version strings that match the query filter and are visible to the audit role. Historical notes predate this export and report that the ledger relation was missing at those checkpoints. [Earlier foundation evidence](validation.md) · [Admissions deployment record](phase5-integration.md)
- **Supported explanation.** Operators documented applying phases 5–8 through the SQL Editor outside the version ledger. That accounts for the recorded applies without matching CLI history. Later manual applies, a restore or a ledger rebuild remain possible explanations for the remaining gap. No supplied evidence establishes which occurred or how every version arrived. Compare deployment records and the effective catalog before considering repair. A matching final shape cannot distinguish the original script from equivalent DDL, and newer definitions may supersede older ones. [Timetable deployment record](phase6-timetable.md) · [Operations deployment record](phase7-operations.md) · [Communications and Storage deployment record](phase8-communications.md)

Treat the result as **unreconciled migration history**. Do not replay the active chain or mobile SQL into the shared project in response to missing ledger rows. The historical [staging worksheet](staging-recovery-and-scenarios.md) records object presence under a ledger-status heading. Use the current export for ledger evidence and the worksheet as historical catalog evidence.

## Active migrations and deployment evidence

Prerequisites below identify the main objects each migration builds on. Replay the complete chain in filename order on a clean isolated database. **Every row below is absent from the exported ledger.** For rows marked **Catalog**, the observed final objects support presence, while the original apply method, time and complete definition equivalence remain unsigned.

| Version | Purpose | Main prerequisites | Available hosted evidence |
| --- | --- | --- | --- |
| [202612020001](../../supabase/migrations/202612020001_core_schools_staff_academics.sql) | Schools, active staff and profiles, academic years, assignments, pupils, enrolments, tenant and AAL2 helpers | Supabase Auth and base PostgreSQL environment | **Catalog**. Foundation handover records table, RLS and constraint checks. [Validation](validation.md) |
| [202612020002](../../supabase/migrations/202612020002_families_guardians_links_invitations.sql) | Family identities, guardians, verified links, invitations and devices with lifecycle and column controls | Core schools, pupils and profiles from `202612020001` | **Catalog**. Family and device shapes and policies present. |
| [202612020003](../../supabase/migrations/202612020003_invitation_redemption_and_device_rpcs.sql) | Atomic invitation redemption, family/link lifecycle, device token clearing and revocation | Family objects from `202612020002`, Auth and pgcrypto | **Catalog**. Current signatures present. Pilot hardening later replaces these bodies. |
| [202612030001](../../supabase/migrations/202612030001_admissions_notifications_attendance.sql) | Admissions confirmation, enrolment notifications and daily pupil attendance | Core tenancy, classes, enrolment, staff and assignment helpers | **Deployment recorded**. Manual SQL Editor apply on 3 December 2026. Final structures present. [Phase 5](phase5-integration.md) |
| [202612030002](../../supabase/migrations/202612030002_timetable_family_reads.sql) | Timetable and overlap exclusion, family child and attendance projections | Academic and family scope, daily attendance, `btree_gist` | **Deployment recorded**. Manual apply on 3 December 2026. Narrow hosted timetable smoke is recorded separately. [Phase 6](phase6-timetable.md) · [Validation](validation.md) |
| [202612030003](../../supabase/migrations/202612030003_fees_transport_assessments.sql) | Fees and payments, transport routes and boarding, assessments and child projections | Enrolments, child scope from Phase 6, school staff and tenant helpers | **Deployment recorded**. SQL Editor apply on 3 December 2026 after rollback-only trial. [Phase 7](phase7-operations.md) |
| [202612030004](../../supabase/migrations/202612030004_family_communications_learning.sql) | Family invitations and messaging, learning publication and responses | Family links and invitations, current child enrolment, teaching assignments | **Deployment recorded**. Applied with private Storage in one SQL Editor transaction on 3 December 2026. [Phase 8](phase8-communications.md) |
| [202612030005](../../supabase/migrations/202612030005_private_learning_storage.sql) | Private learning bucket, attachment metadata, scoped upload and read access | Phase 8 learning posts and predicates, managed Storage | **Deployment recorded**. Same transaction as `202612030004`. Bucket and policy metadata observed. [Phase 8](phase8-communications.md) |
| [202612080001](../../supabase/migrations/202612080001_guardian_privacy_and_auth_hardening.sql) | Guardian privacy, active-family checks and AAL2 access to internal safeguarding notes | Guardian links, family lifecycle and teacher/admin authorization | **Catalog**. Historical worksheet records restricted notes and expected RPC. [Staging worksheet](staging-recovery-and-scenarios.md) |
| [202612090001](../../supabase/migrations/202612090001_staff_provisioning_and_assignments.sql) | Staff provisioning, deactivation and class assignment RPCs | Core staff, profiles, classes and school-admin MFA helper | **Catalog**. Current staff RPCs present. Later invite and offboarding migrations harden mutations. |
| [202612090002](../../supabase/migrations/202612090002_transfers_rollover_and_history.sql) | Transfers, year rollover, historical family access and request IDs for writes | Enrolment and assignment lifecycle, family scope, attendance, fees, assessments and learning | **Catalog**. Transition relations and historical projections present. |
| [202612090003](../../supabase/migrations/202612090003_pilot_invites_register_recaps.sql) | Verified staff invitation redemption, full registers and drafts, corrections, recap reviews and idempotency | Staff provisioning and academic transitions, daily attendance and learning posts, Auth | **Catalog**. Final staff invitation, register and recap structures present. |
| [202612090004](../../supabase/migrations/202612090004_pilot_hardening_and_boundaries.sql) | Enforce invite-only staff, preserve draft versions and approved recaps, and apply database pilot boundaries | `202612090001`–`202612090003` plus underlying family, operational and learning objects | **Catalog**. Pilot helper and setting present, with the stored flag off in the audited project. Real-role pilot denial pending for the intended target. |
| [202612100001](../../supabase/migrations/202612100001_learning_storage_hardening.sql) | Storage metadata checks on finalization and privileged stale-upload cleanup | Attachment lifecycle from `202612030005`, managed Storage and current learning policy | **Catalog**. Finalization and cleanup signatures present. Managed Storage operations require separate evidence. |
| [202612150001](../../supabase/migrations/202612150001_staff_offboarding_authorization.sql) | Require active, role-matched staff membership and revoke pending invitations on deactivation | Core staff/profile model, administrative RPCs and pilot staff invitations | **Catalog**. Current membership and staff/invitation RPCs present. Session and private-file denial still need release evidence. |
| [202612150002](../../supabase/migrations/202612150002_staff_invitation_activation.sql) | Delivery claims, identity binding and trusted initial-password evidence | Staff invitation model and locking from pilot and offboarding, Auth user triggers | **Catalog**. Activation tables, functions and Auth trigger links present. SMTP and activation proof pending. |
| [202612150003](../../supabase/migrations/202612150003_staff_password_recovery.sql) | Server-only recovery eligibility, attempt budgets and reset claims | Active staff authorization, Auth sessions and the staff credential lifecycle | **Catalog**. Recovery relations and service-only RPC grants observed. Provider-direct recovery and session behavior require separate tests. |
| [202612170001](../../supabase/migrations/202612170001_assigned_teacher_message_receipts.sql) | Tighten assigned-teacher thread scope and add message delivery acknowledgments | Family messaging and its pilot/relationship helpers, current enrolment and assignments | **Catalog**. Delivery column and acknowledgment signature present. Verify with two participants, reassignment and stale sessions. |

## Mobile compatibility decisions

These are proposed dispositions for the team to approve. Catalog data supplies signatures and grants. The behavior notes draw on [mobile compatibility SQL](https://github.com/Mints-ai/CLASSIOMOBAPP/blob/0d75222/supabase/migrations/classio_dev_mobile_compat.sql). Confirm the deployed bodies before approving retention or removal. Check mobile and other consumers before retiring any callable object.

| Hosted function | Proposed disposition | Authorization and acceptance gate |
| --- | --- | --- |
| `is_my_verified_student` | **Retain temporarily** as a dependency of compatibility policies | Verify linked-school semantics, active verified links and pilot denial. Restrict execution to necessary roles after testing policy dependencies. Remove with the final dependent policy. |
| `mark_school_notice_read` | **Replace** with shared `set_family_learning_response` and `get_my_child_learning_posts` | Authorize the approved notice for the selected enrolment. Verify read state after reload. Decide separately if acknowledgment must be household-wide. |
| `respond_event` | **Replace** with the shared learning response contract | Test approved event, selected enrolment and supported response values. The wrapper accepts permission and concurrency fields that its source does not enforce. Product must decide if those semantics are required. |
| `report_absence` | **Retain only if structured absence reporting is in scope** | Require a verified active child, valid date range, authorized staff recipient, consistent idempotency and no change to official marks. For informal notification, use approved family messaging. |
| `post_reading_group` | **Retire from the connected baseline** pending a shared feature decision | If approved later, specify audience and moderation, derive the actor server-side, and verify that reads and writes obey child and school scope. |
| `add_study_block` | **Retire from the connected baseline**. Use local personal blocks unless sync is approved. | Keep personal data partitioned by local account and child. If sync is needed, define the ownership and retention workflow before exposing writes. |
| `submit_transport_update` | **Retain only with an approved structured trip-change workflow** | Verify child, school, route assignment, trip date and leg, and repeat submissions. The shared boarding RPC records staff observations and has different semantics. |
| `withdraw_transport_update` | **Retain only alongside an approved submission contract** | Verify the caller may withdraw the same authorized request. Cover replays, revoked links and settled or historical changes. |
| `join_club` | **Retire from the connected baseline** while clubs remain demo-only | Before enabling, enforce the club and child's school together in the data model and all write paths. Verify active enrolment and idempotency. |
| `leave_club` | **Retire from the connected baseline** with `join_club` | Require the same school and relationship checks. Verify another school or family cannot remove membership. |
| `start_thread` | **Replace** with `open_family_teacher_thread` and the shared contacts RPCs | Require a valid enrolment, verified family and currently assigned teacher. Verify invalid or stale combinations are denied. |
| `send_mobile_family_message` | **Replace** with `send_family_teacher_message` | Verify participant access, idempotent request IDs, current assignment, pilot denial and the existing send rate limit. |
| `report_message` | **Replace if reporting ships. Otherwise retire from the connected baseline.** | Current compatibility source inserts a report without verifying thread membership. Require current participant access to the stored message, a stored actor identity, duplicate handling and an approved moderator access/retention policy. Keep reporting unavailable until verified. |

The hosted compatibility `report_message`, `join_club` and `leave_club` signatures match the latest mobile caller argument names. A signature match does not address the missing authorization. The exported direct-write policies check reporter identity alone for reports and child verification alone for club membership. Do not use broad table grants to resolve denied reads. Grant decisions must cover direct Data API writes and definer RPCs independently. [Latest mobile callers](https://github.com/Mints-ai/CLASSIOMOBAPP/blob/0d75222/apps/mobile/src/data/live.ts#L1049)

### Missing hosted contracts

| Missing function | Supported replacement or disposition |
| --- | --- |
| `accept_invite` | Use `redeem_family_invitation(p_token)` after verified Auth. Web can use the Boolean `check_family_invitation` preflight. Mobile already calls redemption. |
| `current_guardian_id` | Use `current_active_family_id()` for family identity and an authorized guardian lookup only when needed. A family ID cannot substitute for a guardian ID. |
| `register_device` | Use column-scoped `family_devices` registration and metadata updates for the active family and Auth user. Validate stable device identifiers, repeated registration and token rotation. |
| `remove_device` | Use `clear_family_device_push_token(p_device_id)` on normal logout. Reserve `revoke_family_device` for explicit revocation and test the different lifecycle semantics. |
| `delete_guardian_account` | No shared equivalent. Keep the live deletion action unavailable until the team approves identity verification, relationship and retention handling, audit, device cleanup, and Auth/session effects. |

[Shared invitation and device RPCs](../../supabase/migrations/202612090004_pilot_hardening_and_boundaries.sql) · [Device registration policies](../../supabase/migrations/202612020002_families_guardians_links_invitations.sql) · [Mobile registration caller](https://github.com/Mints-ai/CLASSIOMOBAPP/blob/0d75222/apps/mobile/src/notifications/pushService.ts#L86)

## Integration gaps and runtime checks

| Area | Current evidence and release check |
| --- | --- |
| Auth, invitations, and recovery | Mobile uses login OTP without account creation and the canonical family redemption RPC. Its best-effort consent write has no family UPDATE policy in the export. Verify verified-email onboarding, interrupted and revoked invitations, consent persistence and safe logout including returned SDK errors. Mobile provider-direct reset does not use Web's staff recovery eligibility, limits or MFA flow. Confirm the provider boundary and authorized roles explicitly. Retain operator-assisted lost-factor recovery. [Mobile Auth](https://github.com/Mints-ai/CLASSIOMOBAPP/blob/0d75222/apps/mobile/src/services/auth.ts) · [Web staff recovery](../../Classio-Next/lib/auth/staff-recovery.ts) · [Recovery runbook](account-and-mfa-recovery.md) |
| Attendance and homework | Mobile uses canonical child and attendance RPCs and the shared learning read/write contract for homework. Verify child switching, confirmed empty versus denied reads, present and absent marks, offline retry and fresh reads on another client. Recheck Web teacher overview unavailable-state behavior in a browser. [Mobile live data](https://github.com/Mints-ai/CLASSIOMOBAPP/blob/0d75222/apps/mobile/src/data/live.ts#L139) · [Web teacher overview](../../Classio-Next/app/components/shared/LiveTeacherOverview.tsx) |
| Notices and learning | Mobile combines `my_school_notices` with `notice_reads`. Both reads lack grants and the view emits constant `read=false`. The current outbox writes shared learning responses instead. Align displayed read state with the enrollment-scoped canonical response and test approved class and school visibility, refetch and retry. [Mobile notice hook](https://github.com/Mints-ai/CLASSIOMOBAPP/blob/0d75222/apps/mobile/src/data/live.ts#L611) · [Mobile outbox](https://github.com/Mints-ai/CLASSIOMOBAPP/blob/0d75222/apps/mobile/src/data/outbox.ts#L178) |
| Messaging and Storage | Shared thread and send contracts exist. Delivery receipts and reporting are separate operations. Verify both participants, current assignment, reassignment, revocation and school isolation. Verify private bucket upload, finalization, authorized downloads and denial for an unrelated or deactivated session. [Shared delivery and assignment changes](../../supabase/migrations/202612170001_assigned_teacher_message_receipts.sql) · [Storage hardening](../../supabase/migrations/202612100001_learning_storage_hardening.sql) |
| Transport and notifications | Shared transport reads exist, while mobile trip-change actions use the compatibility layer and cannot rely on read-back grants. The mobile push sender compares schools but still reads legacy `guardian_devices`, absent in the export. Deployment is unverified. Require current staff membership, authorized recipient scope, current device tokens, and failure handling before enabling push. [Mobile sender](https://github.com/Mints-ai/CLASSIOMOBAPP/blob/0d75222/supabase/functions/send-push-notification/index.ts#L85) |
| Client contracts and QA | Regenerate mobile database types from the pinned shared chain, replace stale legacy mocks, and test live/demo separation. The latest reviewed `live.ts` and `auth.ts` contain 24 double assertions combined, and nine Supabase temporary paths remain tracked. The mobile QA report describes denied reads in an earlier working tree. Retest the current build. [Mobile types](https://github.com/Mints-ai/CLASSIOMOBAPP/blob/0d75222/packages/db-types/src/database.types.ts) · [Mobile QA report](https://github.com/Mints-ai/CLASSIOMOBAPP/blob/0d75222/CLASSIO-QA-REPORT.md) |

For each retained operation, start with a positive control, then verify anonymous, unrelated same-school, cross-school and revoked/deactivated identities. Cover a current and former teacher assignment, active administrator AAL1 and AAL2, and linked versus unlinked family enrolments. Run both staff-only and family-enabled modes on disposable targets. Compare direct table/column privileges, RLS, function owner and execution privileges, `SECURITY DEFINER` search paths, tenant foreign keys, and trigger behavior. Distinguish an empty scoped result, a denied request, and an unavailable backend. Record client and database revisions with the evidence.

## Administrator actions and ownership

1. Confirm the authorized target and operator, the export date and role, the intended pilot mode, and the current deployment freeze. Keep credentials and environment details in the approved private system.
2. Gather version-level apply records and compare a redacted schema inventory with a clean replay of the pinned Web chain. Review final function definitions, effective grants, RLS, constraints, triggers, Storage policies and bucket settings. Resolve platform-object provenance and explicitly classify the compatibility overlay. File unresolved differences by owner.
3. Confirm hosted Auth settings for invite-only access, SMTP and exact callbacks, MFA, Data API exposure and deployed Edge Functions before authorizing runtime checks. Record provider-direct recovery behavior and existing-token limits separately from Web controls. Confirm which project is eligible for the staff-only or family-enabled smoke. The audited project's stored flag is not a request to change it.
4. Obtain approval for a backup and isolated restore rehearsal with database and private Storage recovery evidence. Agree on forward changes, access controls, order, rollback or recovery procedure, and ownership. Reconcile history only after per-version review and a separate recorded approval. Do not infer repair entries solely from object presence. Verify ledger and catalog again after any approved change.

| Owner | Responsibility |
| --- | --- |
| Web backend team | Own the 18-migration baseline and forward-only shared contracts. Review exact definitions, migration dependencies, tenant integrity and canonical behavior. Own Web and SQL release evidence. |
| Mobile application team | Own caller and DTO alignment, cached data and logout, compatibility consumer inventory, untracking generated CLI artifacts and ignoring future copies, and native plus paired-client tests. Disable unsupported connected actions until their contracts are accepted. |
| Supabase project administrator | Own target identity, deployment and ledger evidence, Auth and Storage configuration, grants and Edge Function inventory, backup and restore, and any separately approved hosted change. |
| Reconciliation coordinator | Maintain the checklist below, link redacted evidence, and route ambiguous versions and contract decisions to owners. This work can proceed independently of app and migration changes. |

## Release gates and current blockers

| Gate | Acceptance criteria | Status |
| --- | --- | --- |
| Shared history and recovery | Every version below signed off, with discrepancies addressed and the administrator's evidence and approvals recorded. Fresh and representative upgrade rehearsals pass. Database and private Storage restore verified in isolation. | **Blocking.** None of the 18 reviewed versions is listed in the export. |
| Staff-only Web pilot | Intended environment confirms pilot denial for family reads, writes, messages and attachments. Invite, password creation, login, logout, recovery and AAL2 work. Offboarding removes access with existing and refreshed sessions, and reactivation does not restore revoked invitations. | **Pending target acceptance.** The audited environment had the pilot flag off. Existing targeted evidence is narrower than this gate. |
| Family-enabled Web | Verified onboarding, linked-child attendance, scoped learning, messaging and private attachments work with real synthetic identities. Revoked, unlinked and cross-school requests are denied. SMTP and callback evidence recorded. | **Pending paired runtime verification.** Catalog parity is insufficient. |
| Connected mobile | Typed shared contract and offline tests pass on the release revision. Login, cold-start logout, cached account isolation, child switching, notices, messaging, homework and transport are verified end to end. Push, reports, clubs and deletion stay unavailable unless individually approved and verified. | **Blocking.** Compatibility read grants, token management, notice persistence and privileged function decisions are unresolved. |
| Authorization regression | Isolated executable [SQL suites](../../supabase/tests) and relevant client checks pass. Treat SQL test 03 as an Auth/concurrency procedure. Record positive and negative role tests and managed Storage behavior. [Offline CI](../../.github/workflows/offline-ci.yml) covers client verification separately. | **Pending release evidence.** This handover did not rerun runtime or SQL tests. |

## Version-by-version sign-off

Complete each row with a restricted evidence reference and operator/date. Confirm the deployed definition or documented superseding migration, check grants, RLS, constraints and trigger effects where applicable, and record the approved ledger disposition. Use `verified`, `superseded with evidence`, or `open` for the definition review. Sign only after the database administrator and Web backend reviewer agree. A blank means pending.

| Version | Definition and security review | Apply evidence reference | Approved ledger disposition | Web reviewer / date | DB operator / date |
| --- | --- | --- | --- | --- | --- |
| `202612020001` | | | | | |
| `202612020002` | | | | | |
| `202612020003` | | | | | |
| `202612030001` | | | | | |
| `202612030002` | | | | | |
| `202612030003` | | | | | |
| `202612030004` | | | | | |
| `202612030005` | | | | | |
| `202612080001` | | | | | |
| `202612090001` | | | | | |
| `202612090002` | | | | | |
| `202612090003` | | | | | |
| `202612090004` | | | | | |
| `202612100001` | | | | | |
| `202612150001` | | | | | |
| `202612150002` | | | | | |
| `202612150003` | | | | | |
| `202612170001` | | | | | |

Record separate release approvals for the staff-only Web pilot, family-enabled Web and connected mobile. A migration sign-off covers the database version only.
