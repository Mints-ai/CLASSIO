<p align="center">
  <img src="classio-cover.svg" alt="Classio · School management for Classes 1–4" width="960" />
</p>

# Classio

Classio is a school management web app for administrators, teachers and families. It supports a browser-based demo and a separate Supabase deployment with authenticated school records.

[Quick start](#quick-start) · [Live workspaces](#live-workspaces) · [Configuration](#supabase-configuration) · [Verification](#verification) · [Release checklist](#release-checklist)

## Current status

**17 December 2026 · pilot development**

The default Supabase deployment is staff-only. Family onboarding, attendance, learning and messaging are available by opt-in. Local checks passed. Hosted email delivery, live sign-in and production readiness still need [staging verification](#release-checklist).

| Mode | Available workspaces | Data and access |
| --- | --- | --- |
| Demo | Management, teacher and family | Fictional data and browser storage. Some demo screens cover more features than the live app. |
| Supabase staff pilot | Management and teacher | Staff sign in through Supabase Auth. Administrators require AAL2 multi-factor authentication. The database defaults to staff-only access. |
| Family-enabled Supabase | Staff plus selected family modules | Verified families can access linked pupils. Schools can separately enable invitations and child-link management. |

### Recent changes

| Area | What users can do |
| --- | --- |
| Draft protection | Cancel closing a shared editor to keep unsaved changes. Return to an unsent message after switching tabs or children. Message drafts stay in memory and are lost on reload. |
| Accessibility and layout | Navigate shared dialogs by keyboard, return focus to the previous control on close and use responsive dashboard navigation. Attendance calendar buttons announce the full date and mark. |
| [Family onboarding](Classio-Next/README.md#family-onboarding) | Administrators can email, replace or revoke invitations. Guardians verify their email and redeem a one-time code valid for 48 hours. |

## Quick start

Use Node.js 22 or newer and npm. The CI workflow uses Node.js 24.24.0. Run these commands from the repository root.

```bash
cd Classio-Next
npm ci
```

For the demo, create or edit `Classio-Next/.env.local` and set the following line. Preserve any other local settings.

```dotenv
NEXT_PUBLIC_CLASSIO_AUTH_MODE=demo
```

Run `npm run dev` from `Classio-Next/` and open [localhost:3000](http://localhost:3000). The browser demo runs without a database. The app requires an explicit `demo` or `supabase` mode and rejects missing or invalid values.

## Live workspaces

| Workspace | Implemented workflows |
| --- | --- |
| **Administration** · `/management` | Manage academic years, classes, staff invitations and assignments. Review filtered admissions, confirm enrolments, transfer pupils and roll over enrolments. Manage timetables, attendance, manual fees, transport, assessments and learning approvals. |
| **Teacher** · `/teacher` | Review today's classes and timetable, receive enrolment alerts and open the selected class register. Save drafts, reconcile attendance conflicts, review corrections, record assessments and boarding, submit lesson recaps and exchange messages when enabled. |
| **Family** · `/student` | Select a verified child, view monthly attendance and prior enrolment periods, respond to approved learning posts, download private files and message assigned teachers. Each module has its own switch. |

### How the workflows connect

- **Admissions.** Confirming an offer creates an enrolment and alerts assigned teachers. Repeated confirmation returns the existing enrolment. Fee setup and family access are separate steps.
- **Attendance.** Registers use the school date in India. A conflicting save retains the draft for reconciliation. Family month totals count only recorded marks. Missing marks never count as absences.
- **Learning.** Teachers submit notices, homework, materials, events, activities and lesson recaps for review. An approved recap remains visible until its replacement is approved. The private `classio-learning` bucket supports PDF, MP4 and WebM attachments.
- **Messaging.** Verified families and currently assigned teachers can exchange private messages. Retrying a failed send reuses its request ID. **Sent** means the database accepted the message. **Delivered** means the recipient's app fetched and acknowledged it. There is no human read receipt.

### Account access

| User | Where to start |
| --- | --- |
| Staff | Activate an invitation at `/staff/invite` or reset a password at `/staff/recovery`. |
| School administrator | After MFA, open **Management → Families** to invite a guardian, link another child or revoke access. This tab requires onboarding. |
| Invited guardian | Open `/family/invite` with the latest school code. Verify the invited email, then select **Activate family account**. |
| Returning guardian | Open **Family sign-in** from `/login` or visit `/student` directly. Request a fresh email link or verification code. |

Family timetable, fees, transport and progress screens remain outside the live module list.

## Supabase configuration

Use a server-capable Next.js deployment. Configure the following settings in `Classio-Next/.env.local` for local development or in the deployment environment.

```dotenv
NEXT_PUBLIC_CLASSIO_AUTH_MODE=supabase
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>

CLASSIO_PARENT_ATTENDANCE_ENABLED=false
CLASSIO_FAMILY_LEARNING_ENABLED=false
CLASSIO_FAMILY_MESSAGING_ENABLED=false
CLASSIO_FAMILY_ONBOARDING_ENABLED=false
```

1. Reconcile the target database ledger with the [18 ordered migrations](supabase/migrations/) from `202612020001` through [`202612170001`](supabase/migrations/202612170001_assigned_teacher_message_receipts.sql). Apply missing migrations in order. The latest migration restricts existing conversations to current assignments and adds delivery receipts.
2. Configure [staff authentication and email delivery](Classio-Next/README.md#live-supabase-mode-two-role-staff-pilot) and [password recovery](Classio-Next/README.md#staff-password-recovery). Keep server secrets and SMTP credentials out of source control and public environment variables.
3. For the staff pilot, leave all family flags off. For an approved family environment, verify that `is_staff_only_pilot_mode()` returns `false`, configure the [family callback and modules](Classio-Next/README.md#family-learning-and-messages), then enable only the required flags. Messaging enables both ends of the conversation.
4. To invite new families, enable at least one family module and set `CLASSIO_FAMILY_ONBOARDING_ENABLED=true`. Follow the [email and callback setup](Classio-Next/README.md#family-onboarding). Keep public signup disabled.
5. Restart the server after configuration changes. Rebuild when changing public build settings. Application flags control navigation. Supabase policies and database functions authorize data access.

Use the [synthetic seed](supabase/seed/dev_seed.sql) only in an isolated development database. The optional demo PostgreSQL schema, legacy bridge and draft SQL files are separate from the ordered Supabase migrations.

## Verification

| Local check with family onboarding changes | Result |
| --- | --- |
| Node.js regression tests | 83 passed, 0 failed |
| TypeScript and Next.js production build | Passed using offline build settings |
| Fresh PostgreSQL 16 database | All 18 migrations and the synthetic seed applied with local Supabase Auth and Storage fixtures |
| Selected SQL suites | 04, 08, 09, 13, 14, 18 and 19 passed. Coverage includes invitation activation, replacement, expiry, revocation, replay, messaging, storage, registers, recap review and pilot boundaries. |
| Hosted Supabase and browser journeys | Pending. The local fixtures do not exercise hosted email, managed Storage or live sessions. |

Run the application checks from `Classio-Next/` after installing dependencies and configuring a mode.

```bash
node --import ./tests/register-loader.mjs --test tests/*.test.mjs tests/phase33/*.test.mjs
npm run typecheck
npm run build
```

[Offline CI](.github/workflows/offline-ci.yml) checks whitespace, installs locked dependencies and runs these checks on pull requests to `main` and manual dispatch. SQL suites and deployment are separate. [SQL test 03](supabase/tests/03_invitation_mfa_concurrency_test_plan.sql) is a live Auth and concurrency test plan.

## Release checklist

Record expected and observed results in the [staging and recovery worksheet](docs/handover/staging-recovery-and-scenarios.md). All four shared school scenarios are still marked pending.

- [ ] Reconcile hosted schema, policies, private storage and migration history.
- [ ] Rehearse staff invitations, password setup, MFA, recovery and deactivated-staff access removal.
- [ ] Test [family onboarding](Classio-Next/README.md#family-onboarding) with synthetic accounts. Check inbox delivery, activation, repeat sign-in and revoked access. Confirm the staff pilot still blocks family routes.
- [ ] Verify admission alerts, teacher-to-parent attendance, teacher reassignment and approved private files across two synthetic schools. Include two-session attendance conflicts and messaging receipts.
- [ ] Compare demo and live screens in light and dark themes at 390, 768 and 1440 px. Check keyboard focus, unsaved edits, zoom and sidebar overlap.
- [ ] Restore database records and private objects together in isolation. Verify contents and permissions before production rollout.

The [security review](SECURITY-README.md) covers an earlier revision, `94a3934`. Revalidate its findings against the deployment candidate.

## Repository guide

The web app uses Next.js App Router, React, TypeScript and Tailwind CSS. Live workspaces use authenticated Supabase reads and database functions alongside server-authorized Next.js route handlers.

| Path | Purpose |
| --- | --- |
| [Application](Classio-Next/app/) · [shared workspaces](Classio-Next/app/components/shared/) | Role pages, navigation, demo views and live components |
| [API routes](Classio-Next/app/api/) · [application libraries](Classio-Next/lib/) | Staff actions, academic workflows, authentication, Supabase clients and types. The Moodle endpoint currently returns `needs_setup`. |
| [Application tests](Classio-Next/tests/) · [database tests](supabase/tests/) | Offline regressions, synthetic SQL checks and live test plans |
| [Demo database](Classio-Next/database/) · [Worker](Classio-Next/worker/) · [D1 schema](Classio-Next/drizzle/) | Optional demo services and account-scoped enrolment alerts. See [demo setup](Classio-Next/README.md#hosted-demo-build). |
| [Handover](docs/handover/) · [mobile roadmap](docs/handover/mobile-roadmap.md) | Operational notes and shared backend contracts. This repository contains the web app. Mobile client integration is tracked separately. |

## Contributing

Branch from `main`, run the checks above and describe the affected roles and test results in the pull request. For UI changes, check narrow and desktop layouts. For database changes, include a forward migration and a focused SQL test.
