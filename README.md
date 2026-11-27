<div align="center">

# ◒ CLASSIO

### **One School. One Connected Community.**

An interactive school communication and learning-visibility portal prototype connecting **School Management**, **Teachers**, and **Parents** for Classes 1–4.

[![Project Development](https://img.shields.io/badge/Project%20Development-Ongoing-5f43c9?style=for-the-badge)](README.md#project-status)
[![Architecture Status](https://img.shields.io/badge/Architecture-Work%20in%20Progress-d97706?style=for-the-badge)](README.md#platform-architecture-wip)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A5%2022-339933?style=flat-square&logo=node.js&logoColor=white)](package.json)
[![JavaScript](https://img.shields.io/badge/JavaScript-Vanilla%20ES%20Modules-F7DF1E?style=flat-square&logo=javascript&logoColor=black)](public/app.js)
[![HTML5](https://img.shields.io/badge/HTML5-Semantic%20UI-E34F26?style=flat-square&logo=html5&logoColor=white)](public/index.html)
[![CSS3](https://img.shields.io/badge/CSS3-Responsive%20Grid-1572B6?style=flat-square&logo=css3&logoColor=white)](public/styles.css)
[![PDF Generation](https://img.shields.io/badge/PDF-pdf--lib-4830a8?style=flat-square)](public/vendor/pdf-lib-LICENSE.md)
[![License](https://img.shields.io/badge/License-To%20Be%20Established-lightgrey?style=flat-square)](README.md#license)

[About](#about-classio) • [Key Features](#key-features) • [Architecture (WIP)](#platform-architecture-wip) • [Tech Stack](#technology-stack) • [Getting Started](#getting-started) • [Roadmap](#roadmap)

</div>

---

## Project Status

Classio is currently under active development as a working multi-role prototype.

| Workstream | Current Status | Notes |
| :--- | :--- | :--- |
| **Project Development** | **Ongoing** | Active prototype iteration for Classes 1–4 workflows |
| **Architecture Design** | **In Progress** | Evaluating target backend, data model, and integration boundaries |
| **Architecture Finalisation** | **Pending** | Final backend services, database schema, and auth strategy not yet locked |
| **Feature Development** | **Ongoing** | Core role views and demo simulations implemented locally; intelligence & automation features planned |

> [!WARNING]
> **Prototype Scope:** The current repository runs as a self-contained browser and local Node.js prototype using fictional school records (*Sunrise Public School*, Classes 1A–4A), `localStorage` / `IndexedDB` persistence, and a header role switcher for demonstrations. It is **not** a production deployment.

---

## About Classio

Primary-school communication often fractures across ad-hoc channels and manual workflows:

- **Fragmented WhatsApp communication** — class updates, announcements, and parent questions get buried in noisy group threads without approval or oversight.
- **Paper-based school diaries** — daily lesson recaps, homework notes, and absence slips are easy to miss or lose between school and home.
- **Lack of individual student visibility** — parents rarely see structured academic progress, classroom observations, learning goals, and support updates in one place.
- **Disorganised homework and attendance tracking** — teachers and school leaders lack unified visibility into homework completion, attendance register changes, and absence follow-ups.

**Classio** brings **School Management**, **Teachers**, and **Parents** into one structured portal: teachers prepare updates, resources, and student growth records; school leadership reviews and approves parent-facing communications while monitoring school-wide operations; and parents receive a clear, child-specific view of daily learning, homework, attendance, events, and messages.

---

## Key Features

> All features listed below are verified directly in the current prototype codebase. Upcoming enhancements and unimplemented capabilities are tracked separately in the [Roadmap](#roadmap).

### School Management

| Capability | Implemented Behaviour |
| :--- | :--- |
| **Administrative Dashboard** | *School overview* displays summary metrics (class sections, homework completion totals, daily attendance marked, pending approvals), a *Needs attention* action list, recent school activity log, and quick notice publishing. |
| **Teacher & Student Management** | Manage the staff directory (add/edit staff), assign class teachers to sections (`1A`–`4A`), and maintain pupil enrolment records linked to parent/guardian names with class filtering. |
| **Fee Management** | Review annual fees, payments, outstanding balances and due dates by pupil; record payments and log parent reminders visible in the linked parent portal. Reminder delivery is simulated locally and does not send external messages. |
| **Content Approval Workflows** | Review teacher-submitted *Activity*, *Homework*, *Event*, and *Class group* posts filtered by type or class; approve individually, edit before approval, request changes with a review note, or bulk-approve filtered items. |
| **School-Wide Announcements** | Publish school notices targeted to all classes or a specific class section, track pupil read receipts, and view Class 4A parent/teacher message activity counts. |
| **Oversight & Progress Reports** | Inspect daily attendance registers and change audit logs (previous value, new value, actor, timestamp), track Class 1A–4A lesson recap publishing with follow-up requests, manage events/RSVPs and extracurricular club rosters, and export pupil growth PDF reports. |

### Teacher Panel

| Capability | Implemented Behaviour |
| :--- | :--- |
| **Attendance Management** | Mark daily registers (`Present`, `Absent`, `Late`, `Unmarked`) by date across the main class (`4A`) and assigned subject classes (`2A`, `3A`), and acknowledge parent-submitted absence reports. |
| **Daily Classroom Activities** | View personal and main-class weekly timetables, compose lesson notes in the *Lesson workspace* (with a local sample **"Demo AI"** recap template), and submit class updates or group announcements for approval. |
| **Homework & Teaching Materials** | Set homework with due dates, organise modules and lessons by class, attach local files (PDF up to 20 MB, video up to 100 MB, images up to 10 MB), generate PDF handouts in-browser with `pdf-lib`, add textbook references/links, and optionally attach Moodle course resources. |
| **Student Progress Tracking** | Create and manage *Academic reports*, *Teacher observations*, *Learning goals*, *Support records*, *Attendance records*, *Achievements*, and *Portfolio items* with `Draft`, `Staff only`, or `Approved & shared` visibility; import/validate `.csv` and `.xlsx` rows or preview `.pdf`/`.docx` files; export PDF progress reports. |
| **Parent Communication** | Switch between Class 4A class/subject teacher inboxes to read and reply to direct parent messages, and participate in approved class group discussion threads. |

### Parent Panel

| Capability | Implemented Behaviour |
| :--- | :--- |
| **Child-Specific Activity Feed** | View approved classroom updates, published lesson recaps, class materials, and school/class notices scoped to the linked child (`Anaya Nair`, `Class 4A`), with notice read-receipt confirmation. |
| **Attendance Tracking** | Check today's attendance badge and weekly attendance summary (`Present`, `Absent`, `Late`, `Unmarked`), submit absence reports (date, reason, optional note), and track teacher acknowledgement. |
| **Fee Details** | View the linked child's annual fee, amount paid, balance, due date, payment history and school fee reminders. |
| **Homework Checklist** | Review approved homework assignments with due dates, open attached worksheets or Moodle resources, and toggle items between *Mark complete* and *Mark incomplete*. |
| **School Events & Extracurriculars** | RSVP (*Going* / *Not going*) to approved events, complete parent permission checkboxes when required, and browse/enrol/withdraw from capacity-limited extracurricular clubs. |
| **Student Growth & Communication** | Inspect approved growth metrics, subject score trends (3/6/12-month periods), learning goals, portfolio items, and shared support updates; export PDF progress reports; message class/subject teachers directly or reply in open class groups. |

<details>
<summary><strong>Explore Built-in Guided Demo Simulations (10 Interactive Walkthroughs)</strong></summary>

Classio includes a **Demo simulations** tab (`public/simulations.js`) that temporarily seeds clean practice state—without overwriting your regular local demo data—and guides reviewers step by step across roles:

1. **Teacher post approval** — return a post for changes, edit/resubmit, and approve for parents.
2. **Attendance and absence** — acknowledge a parent absence report, update the register, and check audit history.
3. **Homework checklist** — open a worksheet, mark homework complete, and inspect management completion totals.
4. **Events and school notices** — RSVP with permission, mark a notice read, and verify receipts/RSVPs.
5. **Extracurricular sign-ups** — enrol a pupil in a club and inspect the updated roster.
6. **Teacher messages and class groups** — message a subject teacher, reply from their inbox, and post in a class group.
7. **Student growth and support** — create an observation, approve family sharing, track a support case, and check the parent view.
8. **Teaching materials and AI recap** — create a PDF handout, generate a sample recap draft, and approve it.
9. **Moodle resource sharing** — load a simulated Moodle course resource and share it through approval.
10. **Class setup and timetables** — assign a class teacher, enrol a pupil/guardian, and compare teacher/parent timetables.

</details>

---

## Platform Architecture (WIP)

> [!IMPORTANT]
> **Architecture: Work in Progress 🚧**
>
> The Classio architecture is currently being evaluated and refined. The final technical architecture, backend design, database structure, authentication strategy and integrations are yet to be finalised.

### Conceptual & Current Prototype Architecture Diagram (WIP)

The **conceptual diagram** below illustrates how the three user panels currently connect to the browser application, local prototype storage, and fetch-based worker in this repository, alongside the target production layer that remains **pending finalisation**:

```mermaid
flowchart TB
    subgraph Panels["User Role Views (Prototype UI)"]
        direction LR
        SM["School Management Panel"]
        TP["Teacher Panel"]
        PP["Parent Panel"]
    end

    subgraph Client["Client SPA Layer (public/)"]
        App["SPA Controller & Role Switcher (app.js)"]
        Modules["Feature Modules (management, classio-feed, school-day, student-growth, teaching-materials, school-planning)"]
        ClientTools["Client Processing (pdf-lib, GrowthImport CSV/XLSX/DOCX, Demo Simulations)"]
    end

    subgraph PrototypeData["Current Prototype Data & Storage Layer"]
        LS["Browser localStorage (Fictional School State & Demo Records)"]
        IDB["Browser IndexedDB (Uploaded Lesson Files & Attachments)"]
    end

    subgraph WorkerLayer["Worker Layer (worker/index.js)"]
        Worker["Fetch Request Handler (Bundled Static Assets & Routing)"]
        MoodleEndpoint["GET /api/moodle/resources (Optional Read-Only Proxy)"]
        MoodleExt["External Moodle LMS (When Configured via Env)"]
    end

    subgraph TargetArch["Target Production Architecture (WIP - Pending Finalisation)"]
        Future["Backend Services, Persistent Database, Auth & Media Storage (Not Yet Finalised)"]
    end

    SM --> App
    TP --> App
    PP --> App
    App --> Modules
    Modules --> ClientTools
    Modules --> LS
    ClientTools --> IDB
    App --> Worker
    Worker --> MoodleEndpoint
    MoodleEndpoint -.->|"HTTPS + Upstream Auth Headers"| MoodleExt
    Panels -.->|"Proposed Future Migration (WIP)"| Future
```

### Prototype Implementation vs. Pending Architecture

| Layer | Current Prototype Implementation | Target Architecture (WIP — Pending Finalisation) |
| :--- | :--- | :--- |
| **Application Frontend** | Single-page vanilla HTML/CSS/JS application served from `public/` | Architecture and frontend strategy under ongoing evaluation |
| **Backend Services** | Local Node.js dev server (`scripts/dev.mjs`) and fetch worker (`worker/index.js`) serving bundled assets + optional `/api/moodle/resources` proxy | Dedicated backend API design not yet finalised |
| **Database & File Storage** | Client-side browser `localStorage` and `IndexedDB` (ephemeral per-browser demo state) | Persistent server-side database schema and media storage not yet finalised |
| **Authentication & Identity** | UI demo role switcher without login; optional header check (`oai-authenticated-user-id` / `oai-authenticated-user-email`) on Moodle endpoint | Production authentication, session management, and RBAC enforcement pending design |
| **External Integrations** | Optional Moodle `core_course_get_contents` read-only resource lookup; local static "Demo AI" recap template | Production LMS, notification, and AI integrations pending evaluation |

---

## Technology Stack

Only technologies directly present in the repository are listed below:

| Category | Verified Technologies |
| :--- | :--- |
| **Frontend** | ![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white) ![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white) ![JavaScript](https://img.shields.io/badge/JavaScript-Vanilla%20Browser%20Modules-F7DF1E?style=flat-square&logo=javascript&logoColor=black) ![pdf-lib](https://img.shields.io/badge/pdf--lib-Client%20PDF%20Generation-4830a8?style=flat-square) <br> Native `<dialog>` modals, Canvas API, `DecompressionStream` & `DOMParser` (client-side `.xlsx`/`.docx` parsing) |
| **Backend** | ![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A5%2022%20ESM-339933?style=flat-square&logo=node.js&logoColor=white) ![Fetch Worker](https://img.shields.io/badge/Worker-Web%20Fetch%20Handler-5f43c9?style=flat-square) <br> Built-in `node:http`, `node:util`, `node:fs/promises`, and `worker/index.js` (serves bundled assets + `GET /api/moodle/resources` Moodle REST proxy) |
| **Database / Storage** | ![localStorage](https://img.shields.io/badge/localStorage-Prototype%20State-645b75?style=flat-square) ![IndexedDB](https://img.shields.io/badge/IndexedDB-Local%20File%20Blobs-645b75?style=flat-square) <br> Browser-local persistence only (`classroom-day-demo-v1` and `classroom-day-material-files`); no backend database is implemented yet |
| **Authentication** | ![Demo Switcher](https://img.shields.io/badge/Portal%20Auth-Demo%20Role%20Switcher-d97706?style=flat-square) ![Header Auth](https://img.shields.io/badge/Moodle%20API-Upstream%20Header%20Check-5f43c9?style=flat-square) <br> Prototype UI role switcher for demonstrations; `/api/moodle/resources` checks `oai-authenticated-user-id` and `oai-authenticated-user-email` against `MOODLE_REVIEWER_EMAIL` |
| **Development Tools** | ![Node Watch](https://img.shields.io/badge/Dev%20Server-node%20--watch--path-339933?style=flat-square) ![Asset Bundler](https://img.shields.io/badge/Build-Custom%20ESM%20Bundler-4830a8?style=flat-square) ![Zero Dependencies](https://img.shields.io/badge/Dependencies-0%20External%20npm%20Packages-21724b?style=flat-square) <br> Custom `scripts/dev.mjs` and `scripts/build.mjs` with zero external `dependencies` or `devDependencies` |

---

## Screenshots and Preview

> Screenshot image files are not yet committed to the repository. Once UI captures are taken from the running local app (`http://127.0.0.1:4173`), add them under a dedicated folder such as `docs/screenshots/` and embed them in the placeholders below.

| Screen | Role | Placeholder Status & Suggested Location |
| :--- | :--- | :--- |
| **School Management Dashboard** | School Management | *Screenshot pending* — capture *School overview* (`role = management`, `#today`) and place at `docs/screenshots/school-management-dashboard.png` |
| **Teacher Dashboard** | Teacher | *Screenshot pending* — capture *Today* (`role = teacher`, `#today`) and place at `docs/screenshots/teacher-dashboard.png` |
| **Parent Dashboard** | Parent | *Screenshot pending* — capture *Daily feed* (`role = parent`, `#today`) and place at `docs/screenshots/parent-dashboard.png` |
| **Attendance Management** | Management / Teacher / Parent | *Screenshot pending* — capture the register and absence tracking screens (`#attendance` / `#classes`) and place at `docs/screenshots/attendance-management.png` |
| **Homework Management** | Teacher / Parent | *Screenshot pending* — capture teacher homework submission (`#posts` / `#lesson`) and parent *Homework checklist* (`#homework`) and place at `docs/screenshots/homework-management.png` |

---

## Getting Started

### Prerequisites

- **[Node.js](https://nodejs.org/) v22 or newer** (required for `--watch-path`, ESM support, and Web Fetch APIs; tested with `v22.23.3`)
- **npm** (included with Node.js)

### 1. Clone the Repository

```sh
git clone https://github.com/Mints-ai/CLASSIO.git
cd CLASSIO
```

### 2. Dependencies

Classio currently uses **zero external npm dependencies** (`package.json` contains no `dependencies` or `devDependencies`, and `pdf-lib.min.js` is vendored in `public/vendor/`). No package installation step is required to run the project.

### 3. Environment Configuration (Optional — Live Moodle Testing)

The repository includes [`.env.example`](.env.example) for the optional `/api/moodle/resources` worker endpoint:

```env
MOODLE_BASE_URL=
MOODLE_COURSE_ID=
MOODLE_SERVICE_TOKEN=
MOODLE_REVIEWER_EMAIL=
```

> [!NOTE]
> When running locally with `npm run dev`, [`scripts/dev.mjs`](scripts/dev.mjs) passes an empty `env` object (`{}`) to the worker, so live Moodle calls return `needs_setup` and the UI falls back to the bundled sample worksheet and the guided **Moodle resource sharing** simulation. These variables are used when running `worker/index.js` in a worker runtime that binds environment variables and upstream `oai-authenticated-user-*` headers.

### 4. Run the Development Server

Start the local server (verified in [`package.json`](package.json)):

```sh
npm run dev
```

This runs `node --watch-path=public --watch-path=worker scripts/dev.mjs`, bundles the static assets and worker into `dist/server/index.js`, and starts serving at:

```text
http://127.0.0.1:4173
```

You can override the bind host or port using `HOST` / `PORT` environment variables or CLI flags (e.g., `node scripts/dev.mjs --port 8080`). Use the **Demo view** role selector in the top header to switch between **School management**, **Teacher**, and **Parent**, or open **Demo simulations** in the sidebar to step through guided workflows.

### 5. Build for Deployment Inspection

Package the client assets from `public/` (16 files) and [`worker/index.js`](worker/index.js) into `dist/server/index.js`:

```sh
npm run build
```

---

## Project Structure

```text
CLASSIO/
├── .env.example                 # Template environment variables for optional Moodle proxy
├── .gitignore                   # Ignores build output (/dist/) and local .env / .env.local files
├── package.json                 # Module manifest and npm scripts (dev, build)
├── README.md                    # Project documentation
├── public/                      # Static client-side web application
│   ├── index.html               # App shell, sidebar navigation, role selector, modal dialog host
│   ├── styles.css               # Responsive layout, CSS custom properties, and component styling
│   ├── worksheet.html           # Printable sample Class 4 Maths worksheet (Comparing fractions)
│   ├── sample-fractions.pdf     # Sample PDF attachment for homework and Moodle simulation flows
│   ├── app.js                   # Core SPA router, role switching, state persistence, lessons, absences, messages
│   ├── management.js            # School Management views (overview, staff/classes, pupils, attendance, notices)
│   ├── school-day.js            # Weekly timetables and daily attendance register logic
│   ├── classio-feed.js          # Teacher post composer, approval queue, parent feed, and Moodle catalogue UI
│   ├── teaching-materials.js    # Module/lesson workspace, file uploads, PDF generation, parent material sharing
│   ├── material-files.js        # IndexedDB blob persistence and canvas-based PDF export (via pdf-lib)
│   ├── school-planning.js       # School events, RSVP tracking, and extracurricular club rosters
│   ├── student-growth.js        # Pupil growth dashboard, score trends, support cases, PDF progress reports
│   ├── growth-import.js         # Client-side CSV, XLSX, and DOCX parser/validator for record imports
│   ├── simulations.js           # 10 guided multi-role interactive demo scenarios
│   └── vendor/                  # Vendored third-party browser libraries
│       ├── pdf-lib.min.js       # Client-side PDF creation library
│       └── pdf-lib-LICENSE.md   # MIT License for pdf-lib
├── scripts/                     # Local development and bundling scripts
│   ├── build.mjs                # Bundles public/ assets + worker/index.js into dist/server/index.js
│   └── dev.mjs                  # Node.js HTTP dev server (default http://127.0.0.1:4173) with file watching
└── worker/                      # Fetch-style request handler
    └── index.js                 # Serves bundled assets and GET /api/moodle/resources proxy endpoint
```

---

## Roadmap

### Architecture & Platform Foundation (Ongoing / Pending)

- [ ] **Architecture design (In Progress)** — define final service boundaries, API contracts, and integration patterns.
- [ ] **Architecture finalisation (Pending)** — finalise backend runtime, persistent database schema, cloud file storage, and production authentication strategy.
- [ ] **Production persistence & auth migration** — replace browser-only `localStorage` / `IndexedDB` state and demo role switching with server-backed data and verified accounts.

### Planned Product Features

- [ ] **Enhanced approval management** — expand the current post approval queue with richer multi-stage review rules, audit trails, and automated notifications.
- [ ] **Smart daily digest** — automated end-of-day parent and teacher summaries combining attendance, classroom updates, and upcoming homework.
- [ ] **Student growth intelligence** — longitudinal trend analysis and actionable progress insights building on the current manual growth records and subject scores.
- [ ] **Parent concern management** — structured concern/ticket submission, assignment, SLA tracking, and resolution workflows beyond direct messaging.
- [ ] **Student media consent** — granular per-student photo/video consent preferences and enforcement across shared classroom media (extending beyond current event-level permissions).
- [ ] **Smart absence follow-up** — automated follow-up workflows and multi-day attendance pattern alerts on top of manual absence reporting and acknowledgement.
- [ ] **AI-powered school assistant** — real AI-assisted lesson recaps, draft assistance, and parent/teacher support replacing the current static local *"Demo AI"* template.

---

## Security and Privacy

Because Classio is currently an early-stage prototype, it is important to distinguish between **safeguards implemented in the prototype** and **controls planned for production**:

| Area | Implemented in Prototype | Planned for Production (Pending Architecture Finalisation) |
| :--- | :--- | :--- |
| **Role-Based Access** | UI views separate *School management*, *Teacher*, and *Parent* workflows. `StudentGrowth` hides `draft` and `staff`-only records plus internal support notes/attachments from parent views; `SchoolManagement` keeps detailed absence notes and message threads out of the admin overview. `/api/moodle/resources` verifies `oai-authenticated-user-id` and `oai-authenticated-user-email` against `MOODLE_REVIEWER_EMAIL`. | Server-side authentication, signed session/token validation, strict API-level RBAC enforcement, and removal of the client-side demo role switcher. |
| **Student Data Protection** | Prototype ships exclusively with fictional records (*Sunrise Public School*) stored locally in the user's browser. Dynamic rendering escapes HTML (`escape()`), links validate `http:`/`https:` schemes, and Moodle URLs enforce `https:` and strict module path validation. | Encrypted server-side persistence, school/tenant isolation, data minimisation, retention controls, and server-verified audit logs. |
| **Parent-Child Relationships** | Enrolment records bind pupils to guardians (`management.pupils`), and parent views scope feeds, homework, events, timetables, clubs, and growth records to the linked child (`Anaya Nair`, `Class 4A`). | Verified guardian onboarding, invitation/verification codes, multi-child household switching, and server-side guardian-pupil authorisation checks. |
| **Secure Media Handling** | Client-side validation enforces file types and size caps (20 MB PDF, 100 MB video, 10 MB image in Teaching Materials; 5 MB in Student Growth), sanitizes download filenames, stores blobs locally in `IndexedDB`, and revokes temporary object URLs (`URL.revokeObjectURL`). | Authenticated object storage, server-side MIME/malware scanning, expiring signed download URLs, and student media consent checks prior to serving media. |

---

## Contributing

Contributions, documentation improvements, and prototype feedback are welcome while Classio is in active development.

1. **Fork the repository** and create a descriptive branch from `main` (e.g., `docs/readme-update` or `feat/timetable-polish`).
2. **Keep dependencies minimal** — verify whether existing browser/Node.js capabilities cover your change before proposing external dependencies.
3. **Test locally** using `npm run dev` and verify `npm run build` completes cleanly before opening a pull request.
4. **Describe clearly** what role(s) your change affects (*School Management*, *Teacher*, or *Parent*) and note whether any behaviour uses sample/demo data.
5. **Open a Pull Request** targeting `main` with clear reproduction or verification steps.

---

## License

A repository-level license file has **not yet been established** for Classio (`package.json` currently sets `"private": true` without a `"license"` field). Licensing terms need to be selected and added via a root `LICENSE` file before public open-source distribution.

> Note: The vendored third-party library [`pdf-lib.min.js`](public/vendor/pdf-lib.min.js) included under `public/vendor/` is licensed under the MIT License; see [`public/vendor/pdf-lib-LICENSE.md`](public/vendor/pdf-lib-LICENSE.md).

---

<div align="center">

*Built with care for schools, teachers, parents and every student's journey.*

</div>
