<p align="center">
  <img src="classio-cover.svg" alt="Classio · School management for Classes 1–4" width="960" />
</p>

# Classio

Classio brings daily school operations, classroom activity, and child-specific progress into one platform for administrators, teachers, and families.

[Workspaces](#workspaces) · [Getting started](#getting-started) · [Architecture](#architecture) · [Application setup](Classio-Next/README.md) · [Security review](SECURITY-README.md)

## Workspaces

| Workspace | What it covers |
| --- | --- |
| **School administration** | Oversee classes and staff, review teacher submissions, publish notices, and manage admissions, pupil records, attendance, fees, class timetables, progress reports, and transport. |
| **Teachers** | View teaching schedules, receive class-specific enrolment notifications, mark attendance, draft lesson recaps, organise learning materials, and record pupil observations, track support actions, and manage the transport boarding register. |
| **Parents and guardians** | Follow a child’s school day, timetable, learning materials, homework, attendance, fees, shared progress updates, school notices, activities, and their child’s transport updates. |

Teachers can save observations as drafts, share selected updates with the pupil’s family, and track follow-up actions. Families see shared updates in the child’s **Progress** workspace.

School administrators can record full or partial payments in **Fees**, see the updated balance, and review dated payment history. The demo saves fee records in the current browser.

- **Admissions.** Track applications and offers by class, confirm enrolment, create pupil directory and fee records, and automatically notify the assigned class teacher. Direct pupil additions follow the same workflow. The new pupil is immediately available in the teacher’s register. No placeholder enrolment notifications are generated.
- **Timetable.** School administrators can assign weekly periods for Classes 1A–4A with class, teacher, and room conflict checks. Teachers and families see the applicable schedules.
- **Reports & Analytics.** Compare assessment checkpoints by class, subject, pupil, or score range. Review attendance by class and month, student growth, and teacher follow-ups. Open individual reports, export filtered results as CSV, or print and save to PDF. Assessment and attendance figures are sample data.
- **Transport.** Administrators manage routes and stops, assign pupils, and post trip notices. School administrators can also update driver contact numbers. Teachers mark boarding and drop-off, and families can call their assigned driver, view their child’s status, and report travel changes. Demo updates are shared across roles in the same browser.
- **School Notices.** Administrators post notices that teachers and families can view from their portals.

## Supabase integration

The main branch supports a separate authenticated Supabase live mode. The
classio-dev database includes admissions, enrollment notifications, attendance,
timetables, fee ledger, transport, assessment, verified family onboarding,
private parent–teacher messaging, approved learning posts and private PDF/video
storage. The final communications and storage migrations were applied to
classio-dev on 3 December 2026 and verified for RLS and private bucket settings.
See [application setup](Classio-Next/README.md#live-supabase-mode-phases-58),
[operations checkpoint](docs/handover/phase7-operations.md), and
[communications and learning checkpoint](docs/handover/phase8-communications.md).
The prototype remains separate; managed Auth/Storage end-to-end role testing,
migration-history reconciliation and hosting are still pending.

## Getting started

Use **Node.js 22 or newer** and npm.

```bash
git clone https://github.com/Mints-ai/CLASSIO.git
cd CLASSIO/Classio-Next
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The local application uses browser storage by default and runs without a database. The [application setup guide](Classio-Next/README.md) covers build commands and optional PostgreSQL development.

## Architecture

The application uses **Next.js App Router**, **React**, **TypeScript**, and **Tailwind CSS**. The workspace UI saves local state in the browser. The optional PostgreSQL endpoints can be exercised separately in development. The hosted demo optionally syncs new teacher enrolment alerts through an account-scoped D1 store; local data and production school authentication remain separate.

```mermaid
flowchart LR
    App["Next.js application"] --> Workspaces["Role workspaces"]
    Workspaces --> Browser["Browser storage"]
    App --> API["Development API"]
    API --> Database["Local PostgreSQL"]
    Workspaces --> Hosted["Hosted notification API"]
    Hosted --> D1["Account-scoped D1 alerts"]
```

| Path | Purpose |
| --- | --- |
| [`Classio-Next/app/`](Classio-Next/app/) | Application routes, role navigation, and workspace components |
| [`Classio-Next/app/components/shared/`](Classio-Next/app/components/shared/) | Shared dashboard components, browser persistence, and pupil observation data |
| [`Classio-Next/app/api/`](Classio-Next/app/api/) | Experimental persistence endpoints and a Moodle integration entry point |
| [`Classio-Next/lib/`](Classio-Next/lib/) | Session, HTTP, and database utilities |
| [`Classio-Next/database/`](Classio-Next/database/) | PostgreSQL schema for local development |
| [`Classio-Next/worker/`](Classio-Next/worker/) and [`Classio-Next/drizzle/`](Classio-Next/drizzle/) | Hosted demo Worker and D1 notification schema |

## Development status

> [!NOTE]
> Classio is under active development. A school pilot requires server-enforced access controls, verified guardian-to-pupil relationships, and durable school records. Use fictional records during local development.

The [security review](SECURITY-README.md) records the findings and the commit it covers.

## Contributing

Create a branch from `main`. Run `npm run typecheck` and `npm run build` from `Classio-Next/`. In the pull request, describe the affected workflows and the checks you ran. For workspace changes, verify the relevant roles on desktop and narrow screens.
