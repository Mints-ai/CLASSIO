<div align="center">

# ◒ CLASSIO

### **One School. One Connected Community.**

A multi-role school communication, operations, and learning-visibility platform prototype connecting **School Management**, **Teachers**, and **Parents** for Classes 1–4.

[![Project Development](https://img.shields.io/badge/Project%20Development-Ongoing-5f43c9?style=for-the-badge)](README.md#project-status)
[![Architecture Status](https://img.shields.io/badge/Architecture-Work%20in%20Progress-d97706?style=for-the-badge)](README.md#platform-architecture-wip)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A5%2022-339933?style=flat-square&logo=node.js&logoColor=white)](package.json)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=next.js&logoColor=white)](Classio-Next/package.json)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](Classio-Next/package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=flat-square&logo=typescript&logoColor=white)](Classio-Next/tsconfig.json)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?style=flat-square&logo=postgresql&logoColor=white)](Classio-Next/compose.yaml)
[![JavaScript](https://img.shields.io/badge/JavaScript-Vanilla%20ES%20Modules-F7DF1E?style=flat-square&logo=javascript&logoColor=black)](public/app.js)
[![License](https://img.shields.io/badge/License-To%20Be%20Established-lightgrey?style=flat-square)](README.md#license)

[About](#about-classio) • [Key Features](#key-features) • [Architecture (WIP)](#platform-architecture-wip) • [Tech Stack](#technology-stack) • [Getting Started](#getting-started) • [Roadmap](#roadmap)

</div>

---

## Project Status

Classio is currently under active development and hosts two coexisting tracks in this repository: the original browser-local prototype at the repository root (`public/`, `scripts/`, `worker/`) and an active **Next.js + React + TypeScript + PostgreSQL** migration in [`Classio-Next/`](Classio-Next/README.md).

| Workstream | Current Status | Notes |
| :--- | :--- | :--- |
| **Project Development** | **Ongoing** | Active iteration across Classes 1–4 workflows and the `Classio-Next/` migration |
| **Architecture Design** | **In Progress** | Transitioning from browser-only storage to Next.js + PostgreSQL; evaluating later-stage services |
| **Architecture Finalisation** | **Pending** | Final production auth, RBAC, backend services, and integrations are not yet locked |
| **Feature Development** | **Ongoing** | Core role views, fees (root prototype), presence status, simplified student growth, and guided simulations active |

> [!WARNING]
> **Prototype Scope:** Both the root prototype (`public/`) and the [`Classio-Next/`](Classio-Next/README.md) application use fictional school records (*Sunrise Public School*, Classes 1A–4A) and a header **Demo view** role switcher without school account login or server-enforced role permissions. They are **not** production deployments.

---

## About Classio

Primary-school communication often fractures across ad-hoc channels and manual workflows:

- **Fragmented WhatsApp communication** — class updates, announcements, and parent questions get buried in noisy group threads without approval or oversight.
- **Paper-based school diaries** — daily lesson recaps, homework notes, and absence slips are easy to miss or lose between school and home.
- **Lack of individual student visibility** — parents rarely see structured academic progress, classroom observations, learning goals, and support updates in one place.
- **Disorganised homework, fee, and attendance tracking** — teachers and school leaders lack unified visibility into homework completion, attendance register changes, fee balances, and absence follow-ups.

**Classio** brings **School Management**, **Teachers**, and **Parents** into one structured portal: teachers prepare updates, teaching materials, and student growth records; school leadership reviews and approves parent-facing communications while overseeing attendance, fees, events, and classes; and parents receive a clear, child-specific view of daily learning, homework, attendance, fees, events, and messages.

---

## Key Features

> All features listed below are verified directly in the current codebase (`public/` and `Classio-Next/`). Where a feature currently exists only in one track, it is explicitly noted. Planned features are separated into the [Roadmap](#roadmap).

### School Management

| Capability | Implemented Behaviour |
| :--- | :--- |
| **Administrative Dashboard** | *School overview* displays summary metrics (class sections, homework completion totals, daily attendance marked, pending approvals), a *Needs attention* action list, recent school activity log, and quick notice publishing. |
| **Teacher & Student Management** | Manage the staff directory (add/edit staff), assign class teachers to sections (`1A`–`4A`), and maintain pupil enrolment records linked to parent/guardian names with class filtering. |
| **Fee Management** *(Root prototype)* | Track annual fees, amounts paid, outstanding balances, and due dates across pupils; filter by class and payment status (`Balance due`, `Paid in full`); record payments; log simulated parent reminders visible in the parent view; and surface outstanding fee counts on the dashboard (`public/management.js`). |
| **Content Approval Workflows** | Review teacher-submitted *Activity*, *Homework*, *Event*, and *Class group* posts filtered by type or class; approve individually, edit before approval, request changes with a review note, or bulk-approve filtered items. |
| **School-Wide Announcements** | Publish school notices targeted to all classes or a specific class section, track pupil read receipts, and view Class 4A parent/teacher message activity counts. |
| **Oversight & Progress Reports** | Inspect daily attendance registers (`Present`, `Not marked`, `Absent`, defaulting today's register to `Not marked`) and change audit logs (previous value, new value, actor, timestamp), track Class 1A–4A lesson recap publishing with follow-up requests, manage events/RSVPs and extracurricular club rosters, review all pupils' growth tabs, and export PDF progress reports. |

### Teacher Panel

| Capability | Implemented Behaviour |
| :--- | :--- |
| **Attendance Management** | Mark daily registers via inline `Present`, `Not marked`, and `Absent` buttons by date across the main class (`4A`) and assigned subject classes (`2A`, `3A`), and acknowledge parent-submitted absence reports. |
| **Daily Classroom Activities** | View personal and main-class weekly timetables, compose lesson notes in the *Lesson workspace* (with a local sample **"Demo AI"** recap template), and submit class updates or group announcements for approval. |
| **Homework & Teaching Materials** | Set homework with due dates, organise modules and lessons by class, attach local files (PDF up to 20 MB, video up to 100 MB, images up to 10 MB), generate PDF handouts in-browser with `pdf-lib`, add textbook references/links, and optionally attach Moodle course resources (live proxy in root worker; simulated/stubbed in `Classio-Next/`). |
| **Student Progress Tracking** | Browse a class-filtered, searchable **Pupil directory** (`Student growth`) to open each pupil's workspace with quick actions (*Add observation*, *Upload file*, *Add another record*, *Drafts*, *Recent updates*, and collapsible *View progress and reports* tabs). Create *Academic reports*, *Teacher observations*, *Learning goals*, *Support records*, *Attendance records*, *Achievements*, and *Portfolio items* (`Draft`, `Staff only`, or `Approved & shared`), import/validate `.csv` and `.xlsx` rows or preview `.pdf`/`.docx` files, and export PDF progress reports. |
| **Parent Communication & Presence** | Toggle top-bar **Your status** (`Online` / `Offline`) with automatic check-ins stored locally per browser (`90s` expiry), switch between Class 4A class/subject teacher inboxes to read and reply to direct parent messages, and participate in approved class group threads. |

### Parent Panel

| Capability | Implemented Behaviour |
| :--- | :--- |
| **Child-Specific Activity Feed** | View approved classroom updates, published lesson recaps, class materials, and school/class notices scoped to the linked child (`Anaya Nair`, `Class 4A`), with notice read-receipt confirmation. |
| **Attendance Tracking** | Check today's attendance badge (`Present`, `Not marked`, `Absent`) and weekly attendance summary, submit absence reports (date, reason, optional note), and track teacher acknowledgement. |
| **Fee Details** *(Root prototype)* | View the linked child's annual fee, paid amount, balance due, payment due date, status (`Paid`, `Overdue`, `Due`), payment history, and school fee reminders (`public/app.js`, `public/management.js`). |
| **Homework Checklist** | Review approved homework assignments with due dates, open attached worksheets or Moodle resources, and toggle items between *Mark complete* and *Mark incomplete*. |
| **School Events & Extracurriculars** | RSVP (*Going* / *Not going*) to approved events, complete parent permission checkboxes when required, and browse/enrol/withdraw from capacity-limited extracurricular clubs. |
| **Student Growth & Communication** | View an enhanced *Overview* featuring circular progress rings for Academic progress and Attendance, inline progress rings on score/goal cards, and previous-to-latest score comparisons (`Previous → Latest`) in *Growth & performance*; export PDF progress reports; see teacher `Online` / `Offline` presence indicators in *Messages*; message teachers directly or reply in open class groups. |

<details>
<summary><strong>Explore Built-in Guided Demo Simulations (10 Interactive Walkthroughs)</strong></summary>

Classio includes a **Demo simulations** tab (`public/simulations.js` and `Classio-Next/feature/simulations.js`) that temporarily seeds clean practice state—without overwriting your regular demo data—and guides reviewers step by step across roles:

1. **Teacher post approval** — return a post for changes, edit/resubmit, and approve for parents.
2. **Attendance and absence** — acknowledge a parent absence report, tap `Absent` on today's register, and check audit history.
3. **Homework checklist** — open a worksheet, mark homework complete, and inspect management completion totals.
4. **Events and school notices** — RSVP with permission, mark a notice read, and verify receipts/RSVPs.
5. **Extracurricular sign-ups** — enrol a pupil in a club and inspect the updated roster.
6. **Teacher messages and class groups** — message a subject teacher, reply from their inbox, and post in a class group.
7. **Student growth and support** — open Anaya Nair's record from Student growth, add/approve an observation, track a support case, and check the parent view.
8. **Teaching materials and AI recap** — create a PDF handout, generate a sample recap draft, and approve it.
9. **Moodle resource sharing** — load a simulated Moodle course resource and share it through approval.
10. **Class setup and timetables** — assign a class teacher, enrol a pupil/guardian, and compare teacher/parent timetables.

</details>

---

## Platform Architecture (WIP)

> [!IMPORTANT]
> **Architecture: Work in Progress 🚧**
>
> The Classio architecture is currently being evaluated and refined. While [`Classio-Next/`](Classio-Next/README.md) introduces a Next.js, React, TypeScript, and PostgreSQL persistence layer alongside the original browser/worker prototype, the final technical architecture, production backend design (including planned later-stage services), authentication strategy, and external integrations are yet to be finalised.

### Conceptual & Current Prototype Architecture Diagram (WIP)

The **conceptual diagram** below illustrates both active tracks in the repository—the root browser/worker prototype and the `Classio-Next/` migration—alongside the target production layer that remains **pending finalisation**:

```mermaid
flowchart TB
    subgraph Panels["User Role Views (Prototype UI)"]
        direction LR
        SM["School Management Panel"]
        TP["Teacher Panel"]
        PP["Parent Panel"]
    end

    subgraph RootTrack["Track 1: Root Prototype (public/ + worker/)"]
        RootSPA["Vanilla JS SPA & Feature Modules (public/)"]
        RootStorage["Browser localStorage + IndexedDB"]
        RootWorker["Fetch Worker (worker/index.js)"]
        MoodleExt["External Moodle LMS (Optional Proxy)"]
    end

    subgraph NextTrack["Track 2: Active Migration (Classio-Next/)"]
        NextShell["Next.js 16 + React 19 Shell (app/portal.tsx)"]
        NextModules["Mounted Feature Modules (feature/*.js)"]
        NextAPI["Next.js Route Handlers (/api/demo/state, /api/demo/files, /api/moodle/resources)"]
        SessionLib["HMAC Cookie Session & Origin Guard (lib/session.ts)"]
        PG[("PostgreSQL 17 (classio_demo_sessions & classio_demo_files)")]
    end

    subgraph TargetArch["Target Production Architecture (WIP - Pending Finalisation)"]
        Future["Production Auth, Server RBAC & Later-Stage Services (Not Yet Finalised)"]
    end

    SM --> RootSPA
    TP --> RootSPA
    PP --> RootSPA
    RootSPA --> RootStorage
    RootSPA --> RootWorker
    RootWorker -.->|"HTTPS + Upstream Auth Headers"| MoodleExt

    SM --> NextShell
    TP --> NextShell
    PP --> NextShell
    NextShell --> NextModules
    NextModules -->|"JSON Snapshot + Revision Lock / File Blobs"| NextAPI
    NextAPI --> SessionLib
    NextAPI --> PG
    NextModules -.->|"First-Run Origin Migration (localStorage / IndexedDB)"| RootStorage

    Panels -.->|"Proposed Future Migration (WIP)"| Future
```

### Prototype Tracks vs. Pending Production Architecture

| Layer | Root Prototype (`public/` + `worker/`) | Active Migration (`Classio-Next/`) | Target Architecture (WIP — Pending Finalisation) |
| :--- | :--- | :--- | :--- |
| **Application Frontend** | Single-page vanilla HTML/CSS/JS modules served from `public/` | Next.js 16 + React 19 + TypeScript shell (`app/portal.tsx`) dynamically mounting ES feature modules (`feature/`) | Unified production web (and later-stage Expo parent app mentioned in `Classio-Next/README.md`) |
| **Backend & APIs** | Node.js dev server (`scripts/dev.mjs`) + Fetch worker (`worker/index.js`) with `GET /api/moodle/resources` | Next.js Route Handlers: `GET`/`PUT /api/demo/state`, `GET`/`PUT /api/demo/files/[id]`, `DELETE /api/demo/files`, `/api/moodle/resources` stub | Dedicated production backend APIs (later-stage Fastify service noted in `Classio-Next/README.md`) not yet finalised |
| **Database & File Storage** | Browser `localStorage` (`classroom-day-demo-v1`, `classio-availability:*`) and `IndexedDB` (`classroom-day-material-files`) | PostgreSQL 17 (`compose.yaml`, `database/schema.sql`) storing `jsonb` snapshots (with optimistic `revision` checks) and `bytea` file blobs (up to 20 MB), with lazy browser migration | Final multi-tenant production schema and cloud object storage design pending |
| **Authentication & Identity** | UI demo role switcher; upstream header check (`oai-authenticated-user-id` / `oai-authenticated-user-email`) for Moodle proxy | HMAC-SHA256 signed `httpOnly` / `sameSite: "strict"` browser cookie (`classio_demo`) + same-origin validation; UI still uses demo role switcher | School user accounts, login flows, and server-enforced RBAC pending design |
| **External Integrations** | Optional Moodle `core_course_get_contents` read-only proxy; local static "Demo AI" recap template | `/api/moodle/resources` currently returns `needs_setup`; local static "Demo AI" recap template | Authenticated live Moodle, messaging, fee payment gateways, and AI assistant pending evaluation |

---

## Technology Stack

Only technologies directly verified in the repository are listed below:

| Category | Verified Technologies |
| :--- | :--- |
| **Frontend** | ![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white) ![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white) ![JavaScript](https://img.shields.io/badge/JavaScript-Vanilla%20ES%20Modules-F7DF1E?style=flat-square&logo=javascript&logoColor=black) ![Next.js](https://img.shields.io/badge/Next.js-%5E16.4.6-000000?style=flat-square&logo=next.js&logoColor=white) ![React](https://img.shields.io/badge/React-%5E19.3.1-61DAFB?style=flat-square&logo=react&logoColor=black) ![TypeScript](https://img.shields.io/badge/TypeScript-%5E7.0.2-3178C6?style=flat-square&logo=typescript&logoColor=white) ![pdf-lib](https://img.shields.io/badge/pdf--lib-Client%20PDF%20Generation-4830a8?style=flat-square) <br> Root prototype uses vanilla HTML/CSS/JS + `pdf-lib.min.js`, Canvas API, `DecompressionStream` & `DOMParser` (`.xlsx`/`.docx` parsing). `Classio-Next/` adds Next.js App Router (`app/layout.tsx`, `app/page.tsx`, `app/portal.tsx`), React 19, TypeScript (`strict: true`), and `pdf-lib.cjs`. |
| **Backend** | ![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A5%2022%20ESM-339933?style=flat-square&logo=node.js&logoColor=white) ![Fetch Worker](https://img.shields.io/badge/Worker-Web%20Fetch%20Handler-5f43c9?style=flat-square) ![Next.js API](https://img.shields.io/badge/Next.js-Route%20Handlers-000000?style=flat-square&logo=next.js&logoColor=white) ![pg](https://img.shields.io/badge/node--postgres-pg%20%5E8.23.1-4169E1?style=flat-square) <br> Root uses built-in `node:http`, `node:util`, `node:fs/promises`, and `worker/index.js` (`GET /api/moodle/resources`). `Classio-Next/` implements TypeScript Next.js Route Handlers backed by `pg` connection pooling (`lib/db.ts`) and streaming body limits (`lib/http.ts`). |
| **Database / Storage** | ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17%20%28Classio--Next%29-4169E1?style=flat-square&logo=postgresql&logoColor=white) ![localStorage](https://img.shields.io/badge/localStorage-Root%20Prototype-645b75?style=flat-square) ![IndexedDB](https://img.shields.io/badge/IndexedDB-Root%20File%20Blobs-645b75?style=flat-square) <br> Root prototype persists state in browser `localStorage` and binary attachments in `IndexedDB`. `Classio-Next/` persists `classio_demo_sessions` (`jsonb` + `revision`) and `classio_demo_files` (`bytea`) in PostgreSQL 17 (`Classio-Next/database/schema.sql`). |
| **Authentication** | ![HMAC Session](https://img.shields.io/badge/Classio--Next-HMAC--SHA256%20Cookie-21724b?style=flat-square) ![Demo Switcher](https://img.shields.io/badge/Portal%20Roles-Demo%20Role%20Switcher-d97706?style=flat-square) ![Header Auth](https://img.shields.io/badge/Moodle%20Worker-Upstream%20Header%20Check-5f43c9?style=flat-square) <br> `Classio-Next/` isolates demo sessions with HMAC-SHA256 signed `httpOnly` `sameSite: "strict"` cookies (`classio_demo`) and same-origin guards (`lib/session.ts`); both apps switch roles via the demo selector without user accounts. Root worker checks `oai-authenticated-user-id` / `oai-authenticated-user-email` for Moodle. |
| **Development Tools** | ![Docker Compose](https://img.shields.io/badge/Docker%20Compose-Postgres%2017-2496ED?style=flat-square&logo=docker&logoColor=white) ![Node Watch](https://img.shields.io/badge/Root%20Dev-node%20--watch--path-339933?style=flat-square) ![Custom Bundler](https://img.shields.io/badge/Root%20Build-scripts%2Fbuild.mjs-4830a8?style=flat-square) ![TypeScript Check](https://img.shields.io/badge/Typecheck-tsc%20--noEmit-3178C6?style=flat-square) <br> Root uses zero external npm dependencies (`scripts/dev.mjs`, `scripts/build.mjs`). `Classio-Next/` uses `npm ci` (`package-lock.json`), `docker compose`, `tsc --noEmit`, and `next build` / `next start`. |

---

## Screenshots and Preview

> Screenshot image files are not yet committed to the repository. Once UI captures are taken from either local server (`http://127.0.0.1:4173` for the root prototype or `http://127.0.0.1:3000` for `Classio-Next/`), add them under `docs/screenshots/` and update the placeholders below.

| Screen | Role | Placeholder Status & Suggested Location |
| :--- | :--- | :--- |
| **School Management Dashboard** | School Management | *Screenshot pending* — capture *School overview* (`role = management`, `#today`, including *Needs attention* and fee/approval metrics) and place at `docs/screenshots/school-management-dashboard.png` |
| **Teacher Dashboard** | Teacher | *Screenshot pending* — capture *Today* (`role = teacher`, `#today`, including *Your status* `Online`/`Offline` toggle) and place at `docs/screenshots/teacher-dashboard.png` |
| **Parent Dashboard** | Parent | *Screenshot pending* — capture *Daily feed* (`role = parent`, `#today`) and place at `docs/screenshots/parent-dashboard.png` |
| **Attendance Management** | Management / Teacher / Parent | *Screenshot pending* — capture the `Present` / `Not marked` / `Absent` register buttons and absence tracking views (`#attendance` / `#classes`) and place at `docs/screenshots/attendance-management.png` |
| **Homework Management** | Teacher / Parent | *Screenshot pending* — capture teacher homework submission (`#posts` / `#lesson`) and parent *Homework checklist* (`#homework`) and place at `docs/screenshots/homework-management.png` |

---

## Getting Started

### Prerequisites

- **[Node.js](https://nodejs.org/) v22 or newer** (required for `--watch-path`, ESM support, and Web Fetch APIs)
- **npm** (included with Node.js)
- **[Docker Desktop](https://www.docker.com/products/docker-desktop/)** (required only if running the `Classio-Next/` PostgreSQL 17 container via `compose.yaml`; alternatively provide your own PostgreSQL instance)

### 1. Clone the Repository

```sh
git clone https://github.com/Mints-ai/CLASSIO.git
cd CLASSIO
```

---

### Option A: Run the Root Browser Prototype (`public/` + `worker/`)

The root application uses **zero external npm dependencies** (`package.json` has no `dependencies` or `devDependencies`, and `pdf-lib.min.js` is vendored in `public/vendor/`), so no `npm install` step is needed.

1. **(Optional) Environment Configuration**: Root [`.env.example`](.env.example) documents `MOODLE_BASE_URL`, `MOODLE_COURSE_ID`, `MOODLE_SERVICE_TOKEN`, and `MOODLE_REVIEWER_EMAIL` for worker deployments of `/api/moodle/resources`. Locally, [`scripts/dev.mjs`](scripts/dev.mjs) passes `{}` as `env`, so live Moodle calls return `needs_setup` and the UI uses the sample worksheet and guided simulation.
2. **Start the Development Server** (verified in [`package.json`](package.json)):
   ```sh
   npm run dev
   ```
   Runs `node --watch-path=public --watch-path=worker scripts/dev.mjs`, bundles assets into `dist/server/index.js`, and serves at `http://127.0.0.1:4173` (supports `--host` / `--port` flags or `HOST` / `PORT` env vars).
3. **Production Asset Bundle**:
   ```sh
   npm run build
   ```
   Packages the 16 static assets from `public/` and [`worker/index.js`](worker/index.js) into `dist/server/index.js`.

---

### Option B: Run the Next.js + PostgreSQL App (`Classio-Next/`)

1. **Install dependencies and start PostgreSQL 17** (from `CLASSIO/Classio-Next/`):
   ```sh
   cd Classio-Next
   npm ci
   docker compose up -d db
   ```
   `compose.yaml` starts `postgres:17` on `127.0.0.1:5432` and initializes [`database/schema.sql`](Classio-Next/database/schema.sql).
2. **Configure environment variables**:
   Copy [`Classio-Next/.env.example`](Classio-Next/.env.example) to `Classio-Next/.env.local`, generate a session secret (at least 32 characters), and paste it into `CLASSIO_SESSION_SECRET`:
   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```
   Default `Classio-Next/.env.example`:
   ```env
   DATABASE_URL=postgresql://classio:classio@127.0.0.1:5432/classio
   CLASSIO_SESSION_SECRET=
   ```
   *(If using an external PostgreSQL instance, apply `database/schema.sql` and update `DATABASE_URL`. Behind a reverse proxy, set `CLASSIO_ORIGIN` to the public scheme and host.)*
3. **Start the Next.js Development Server**:
   ```sh
   npm run dev -- --hostname 127.0.0.1
   ```
   Open `http://127.0.0.1:3000`.
4. **Typecheck, Build, and Run Production Server**:
   ```sh
   npm run typecheck
   npm run build
   npm start
   ```
   To stop the PostgreSQL container while preserving data: `docker compose stop db`.

---

## Project Structure

```text
CLASSIO/
├── .env.example                           # Optional Moodle worker environment template
├── .gitignore                             # Ignores /dist/, .env, and .env.local
├── package.json                           # Root prototype manifest (zero external dependencies; dev, build)
├── README.md                              # Repository documentation
├── public/                                # Root static browser prototype (Classes 1–4)
│   ├── index.html                         # App shell, sidebar nav, teacher status host, role switcher
│   ├── styles.css                         # Responsive layout, theme variables, fee/attendance/growth UI styles
│   ├── worksheet.html                     # Printable sample Class 4 Maths worksheet (Comparing fractions)
│   ├── sample-fractions.pdf               # Sample PDF attachment for homework and Moodle simulation flows
│   ├── app.js                             # Core SPA router, role switching, presence polling, localStorage state
│   ├── management.js                      # School Management views (overview, staff, pupils, fees, attendance, notices)
│   ├── school-day.js                      # Weekly timetables and 3-state attendance register buttons
│   ├── classio-feed.js                    # Teacher submissions, approval queue, parent feed, Moodle catalogue UI
│   ├── teaching-materials.js              # Module/lesson workspace, file uploads, PDF creation, parent sharing
│   ├── material-files.js                  # IndexedDB file blob persistence and canvas-to-PDF export
│   ├── school-planning.js                 # School events, RSVP tracking, and extracurricular club rosters
│   ├── student-growth.js                  # Teacher pupil directory, parent progress rings, records & PDF reports
│   ├── growth-import.js                   # Client-side CSV, XLSX, and DOCX parser/validator
│   ├── simulations.js                     # 10 guided interactive multi-role demo scenarios
│   └── vendor/
│       ├── pdf-lib.min.js                 # Vendored pdf-lib library
│       └── pdf-lib-LICENSE.md             # MIT License for pdf-lib
├── scripts/
│   ├── build.mjs                          # Bundles public/ assets + worker/index.js into dist/server/index.js
│   └── dev.mjs                            # Local Node.js >= 22 HTTP dev server (default 127.0.0.1:4173)
├── worker/
│   └── index.js                           # Web Fetch asset handler and GET /api/moodle/resources proxy
└── Classio-Next/                          # Next.js 16 + React 19 + TypeScript + PostgreSQL migration
    ├── .env.example                       # DATABASE_URL and CLASSIO_SESSION_SECRET template
    ├── .gitignore                         # Ignores .next/, node_modules/, *.tsbuildinfo, .env*
    ├── compose.yaml                       # Docker Compose service for PostgreSQL 17
    ├── package.json                       # Next.js, React, pg, and TypeScript scripts & dependencies
    ├── package-lock.json                  # Dependency lockfile for npm ci
    ├── README.md                          # Setup and architecture notes specific to Classio-Next
    ├── tsconfig.json                      # TypeScript strict configuration
    ├── database/
    │   └── schema.sql                     # PostgreSQL tables: classio_demo_sessions & classio_demo_files
    ├── lib/
    │   ├── db.ts                          # PostgreSQL connection pool (pg)
    │   ├── demo-client.ts                 # Optimistic revision-checked state sync client
    │   ├── http.ts                        # JSON helpers and streaming body-size limiter
    │   └── session.ts                     # HMAC-SHA256 cookie session signing & same-origin validation
    ├── app/
    │   ├── globals.css                    # Stylesheet for Next.js portal
    │   ├── layout.tsx                     # Root HTML layout and metadata
    │   ├── page.tsx                       # Home entry rendering <Portal />
    │   ├── portal.tsx                     # Client portal shell mounting feature/portal.js
    │   └── api/
    │       ├── demo/
    │       │   ├── state/route.ts         # GET & PUT JSONB session snapshots with 409 conflict checks
    │       │   └── files/
    │       │       ├── route.ts           # DELETE session files
    │       │       └── [id]/route.ts      # GET & PUT binary file blobs (up to 20 MB)
    │       └── moodle/
    │           └── resources/route.ts     # Moodle API stub (returns needs_setup)
    ├── feature/                           # ES module ports of Classio UI workflows
    │   ├── portal.js, management.js, school-day.js, classio-feed.js,
    │   ├── teaching-materials.js, material-files.js, school-planning.js,
    │   ├── student-growth.js, growth-import.js, simulations.js
    │   └── vendor/
    │       ├── pdf-lib.cjs                # CommonJS build of pdf-lib
    │       └── pdf-lib-LICENSE.md         # MIT License for pdf-lib
    └── public/
        ├── sample-fractions.pdf           # Sample PDF worksheet
        └── worksheet.html                 # Printable sample worksheet
```

---

## Roadmap

### Architecture & Platform Foundation (Ongoing / Pending)

- [ ] **Architecture design (In Progress)** — complete migration alignment between root `public/` and `Classio-Next/`, and evaluate planned later-stage services (such as Fastify APIs and an Expo parent app noted in [`Classio-Next/README.md`](Classio-Next/README.md)).
- [ ] **Architecture finalisation (Pending)** — lock production backend services, database schema, media storage, and authentication strategy.
- [ ] **Feature parity & production auth cutover** — port root Fee Management and live Moodle connectivity into `Classio-Next/`, and replace the demo role switcher with verified school accounts and server-enforced RBAC.

### Planned Product Features

- [ ] **Enhanced approval management** — expand the current post approval queue with richer multi-stage review rules, audit trails, and automated notifications.
- [ ] **Smart daily digest** — automated end-of-day parent and teacher summaries combining attendance, classroom updates, and upcoming homework.
- [ ] **Student growth intelligence** — longitudinal trend analysis and actionable progress insights building on the current growth records and subject score comparisons.
- [ ] **Parent concern management** — structured concern/ticket submission, assignment, SLA tracking, and resolution workflows beyond direct messaging.
- [ ] **Student media consent** — granular per-student photo/video consent preferences and enforcement across shared classroom media (extending beyond current event-level permissions).
- [ ] **Smart absence follow-up** — automated follow-up workflows and multi-day attendance pattern alerts on top of manual absence reporting and acknowledgement.
- [ ] **AI-powered school assistant** — real AI-assisted lesson recaps, draft assistance, and parent/teacher support replacing the current static local *"Demo AI"* template.

---

## Security and Privacy

Classio is currently an active prototype, so it is essential to distinguish between **protections implemented today** and **safeguards planned for production**:

| Area | Implemented in Prototype (`public/` & `Classio-Next/`) | Planned for Production (Pending Architecture Finalisation) |
| :--- | :--- | :--- |
| **Role-Based Access** | UI views separate *School management*, *Teacher*, and *Parent* workflows. `StudentGrowth` excludes `draft` and `staff`-only records plus internal support notes/attachments from parent views; `SchoolManagement` hides detailed absence notes and message threads from the admin overview. Root worker `/api/moodle/resources` verifies `oai-authenticated-user-id` and `oai-authenticated-user-email` against `MOODLE_REVIEWER_EMAIL`. | Server-side user login, session/token authentication, strict API-level RBAC authorisation per role, and removal of the demo role switcher. |
| **Session & Data Integrity** | Both tracks use fictional school data (*Sunrise Public School*), escape dynamic HTML (`escape()`), and validate URL schemes. `Classio-Next/` adds HMAC-SHA256 signed `httpOnly` `sameSite: "strict"` session cookies (`classio_demo`), `timingSafeEqual` verification, same-origin / `Sec-Fetch-Site` checks, parameterized PostgreSQL queries, optimistic `revision` locking (`409 Conflict`), and a 2 MB state payload limit. | Multi-tenant school isolation, encrypted production database storage, data retention/deletion controls, and server-verified audit trails. |
| **Parent-Child Relationships** | Pupil records map to guardians (`management.pupils`), and parent views scope feeds, homework, fees, events, timetables, clubs, and growth records to the linked child (`Anaya Nair`, `Class 4A`). | Verified guardian onboarding, invitation/verification codes, multi-child family switching, and server-side guardian-pupil authorisation checks. |
| **Secure Media Handling** | Client-side validation enforces file types and size caps (20 MB PDF, 100 MB video, 10 MB image in Teaching Materials; 5 MB in Student Growth). `Classio-Next/` enforces a 20 MB binary upload limit, MIME regex validation, `X-Content-Type-Options: nosniff`, and `Content-Disposition: attachment` headers on stored blobs in PostgreSQL `bytea`. | Authenticated cloud object storage, malware/content scanning, expiring signed media URLs, and student media consent verification before delivery. |

---

## Contributing

Contributions, bug fixes, and documentation improvements are welcome while Classio is in active development.

1. **Fork the repository** and create a descriptive branch from `main` (e.g., `docs/readme-update` or `feat/next-fee-parity`).
2. **Keep root prototype dependencies at zero** and avoid unnecessary packages in `Classio-Next/`.
3. **Verify both tracks** when changing shared UI/feature behaviour:
   - Root prototype: run `npm run dev` and `npm run build` at the repository root.
   - Next.js app: run `npm run typecheck` and `npm run build` inside `Classio-Next/`.
4. **Clearly document role impact** (*School Management*, *Teacher*, or *Parent*) and note whether changes use fictional/sample data.
5. **Open a Pull Request** targeting `main` with clear verification steps.

---

## License

A repository-level license file has **not yet been established** for Classio (both root [`package.json`](package.json) and [`Classio-Next/package.json`](Classio-Next/package.json) set `"private": true` without a `"license"` field). Licensing terms need to be selected and added via a root `LICENSE` file before public open-source distribution.

> Note: The vendored third-party `pdf-lib` library under [`public/vendor/pdf-lib.min.js`](public/vendor/pdf-lib.min.js) and [`Classio-Next/feature/vendor/pdf-lib.cjs`](Classio-Next/feature/vendor/pdf-lib.cjs) is licensed under the MIT License; see [`public/vendor/pdf-lib-LICENSE.md`](public/vendor/pdf-lib-LICENSE.md) and [`Classio-Next/feature/vendor/pdf-lib-LICENSE.md`](Classio-Next/feature/vendor/pdf-lib-LICENSE.md).

---

<div align="center">

*Built with care for schools, teachers, parents and every student's journey.*

</div>
