# Classio

Classio is a school management and family communication platform for Classes 1–4. It brings daily school operations, classroom activity, and child-specific progress into three workspaces.

[Getting started](#getting-started) · [Architecture](#architecture) · [Application setup](Classio-Next/README.md) · [Security review](SECURITY-README.md)

## Workspaces

| Workspace | Responsibilities |
| --- | --- |
| **School administration** | Oversee classes and staff, review teacher submissions, publish notices, and manage pupil, attendance, and fee records. |
| **Teachers** | View teaching schedules, mark attendance, draft lesson recaps, organise learning materials, and record pupil observations and support actions. |
| **Parents and guardians** | Follow a child’s school day, timetable, learning materials, homework, attendance, fees, shared progress updates, and activities. |

Teachers can save observations as drafts, share selected updates with the pupil’s family, and track follow-up actions. Families see shared updates in the child’s **Progress** workspace.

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

The application uses **Next.js App Router**, **React**, **TypeScript**, and **Tailwind CSS**.

| Path | Purpose |
| --- | --- |
| [`Classio-Next/app/`](Classio-Next/app/) | Application routes, role navigation, and workspace components |
| [`Classio-Next/app/components/shared/`](Classio-Next/app/components/shared/) | Shared dashboard components, browser persistence, and pupil observation data |
| [`Classio-Next/app/api/`](Classio-Next/app/api/) | Experimental persistence endpoints and a Moodle integration entry point |
| [`Classio-Next/lib/`](Classio-Next/lib/) | Session, HTTP, and database utilities |
| [`Classio-Next/database/`](Classio-Next/database/) | PostgreSQL schema for local development |

## Development status

Classio is under active development. A school pilot requires server-enforced access controls, verified guardian-to-pupil relationships, and durable school records. Use fictional records during local development. See the [security review](SECURITY-README.md) for the findings and the commit it covers.

## Contributing

Create a branch from `main`. Run `npm run typecheck` and `npm run build` from `Classio-Next/`. In the pull request, describe the affected workflows and the checks you ran. For workspace changes, verify the relevant roles on desktop and narrow screens.
