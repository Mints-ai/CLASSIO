<div align="center">

# ◒ CLASSIO

### **One School. One Connected Community.**

A multi-role school communication, operations, and learning-visibility platform prototype connecting **School Management**, **Teachers**, and **Parents** for Classes 1–4.

[![Project Development](https://img.shields.io/badge/Project%20Development-Ongoing-5f43c9?style=for-the-badge)](README.md#project-status)
[![Architecture Status](https://img.shields.io/badge/Architecture-Work%20in%20Progress-d97706?style=for-the-badge)](README.md#platform-architecture-wip)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A5%2022-339933?style=flat-square&logo=node.js&logoColor=white)](Classio-Next/package.json)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=next.js&logoColor=white)](Classio-Next/package.json)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](Classio-Next/package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=flat-square&logo=typescript&logoColor=white)](Classio-Next/tsconfig.json)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?style=flat-square&logo=postgresql&logoColor=white)](Classio-Next/compose.yaml)

[![License](https://img.shields.io/badge/License-To%20Be%20Established-lightgrey?style=flat-square)](README.md#license)

[About](#about-classio) • [Key Features](#key-features) • [Architecture (WIP)](#platform-architecture-wip) • [Tech Stack](#technology-stack) • [Getting Started](#getting-started) • [Roadmap](#roadmap)

</div>

---

## Project Status

[`Classio-Next/`](Classio-Next/) is the application for all three demo roles. It runs on Next.js and React, and starts with browser storage by default. The demo uses fictional records for Sunrise Public School.

[Open the Classio demo](https://classroom-day-primary-demo.adithyadevshiphii.chatgpt.site/)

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

### School Management

| Capability | Implemented Behaviour |
| :--- | :--- |
| **Administrative Dashboard** | *School overview* displays summary metrics (class sections, homework completion totals, daily attendance marked, pending approvals), a *Needs attention* action list, recent school activity log, and quick notice publishing. |
| **Teacher & Student Management** | Manage the staff directory (add/edit staff), assign class teachers to sections (`1A`–`4A`), and maintain pupil enrolment records linked to parent/guardian names with class filtering. |
| **Fee Management** | Track annual fees, amounts paid, outstanding balances, and due dates across pupils; filter by class and payment status (`Balance due`, `Paid in full`); record payments; log simulated parent reminders visible in the parent view, and surface outstanding fee counts on the dashboard. |
| **Content Approval Workflows** | Review teacher-submitted *Activity*, *Homework*, *Event*, and *Class group* posts filtered by type or class; approve individually, edit before approval, request changes with a review note, or bulk-approve filtered items. |
| **School-Wide Announcements** | Publish school notices targeted to all classes or a specific class section, track pupil read receipts, and view Class 4A parent/teacher message activity counts. |
| **Oversight & Progress Reports** | Inspect daily attendance registers (`Present`, `Not marked`, `Absent`, defaulting today's register to `Not marked`) and change audit logs (previous value, new value, actor, timestamp), track Class 1A–4A lesson recap publishing with follow-up requests, manage events/RSVPs and extracurricular club rosters, review all pupils' growth tabs, and export PDF progress reports. |

### Teacher Panel

| Capability | Implemented Behaviour |
| :--- | :--- |
| **Attendance Management** | Mark daily registers via inline `Present`, `Not marked`, and `Absent` buttons by date across the main class (`4A`) and assigned subject classes (`2A`, `3A`), and acknowledge parent-submitted absence reports. |
| **Daily Classroom Activities** | View personal and main-class weekly timetables, compose lesson notes in the *Lesson workspace* (with a local sample **"Demo AI"** recap template), and submit class updates or group announcements for approval. |
| **Homework & Teaching Materials** | Set homework with due dates, organise modules and lessons by class, attach local files (PDF up to 20 MB, video up to 100 MB, images up to 10 MB), generate PDF handouts in-browser with `pdf-lib`, add textbook references/links, and optionally attach Moodle course resources (sample content in the local demo). |
| **Student Progress Tracking** | Browse a class-filtered, searchable **Pupil directory** (`Student growth`) to open each pupil's workspace with quick actions (*Add observation*, *Upload file*, *Drafts*, and *Recent updates*). Create *Academic reports*, *Teacher observations*, *Learning goals*, *Support records*, *Achievements*, and *Portfolio items* (`Draft`, `Staff only`, or `Approved & shared`), import/validate `.csv` and `.xlsx` rows or preview `.pdf`/`.docx` files, and export PDF progress reports. |
| **Parent Communication & Presence** | Toggle top-bar **Your status** (`Online` / `Offline`) with automatic check-ins stored locally per browser (`90s` expiry), switch between Class 4A class/subject teacher inboxes to read and reply to direct parent messages, and participate in approved class group threads. |

### Student Portal for Families

| Capability | Implemented Behaviour |
| :--- | :--- |
| **Child-Specific Activity Feed** | View approved classroom updates, published lesson recaps, class materials, and school/class notices scoped to the linked child (`Anaya Nair`, `Class 4A`), with notice read-receipt confirmation. |
| **Attendance Tracking** | Check today's attendance badge (`Present`, `Not marked`, `Absent`) and weekly attendance summary, submit absence reports (date, reason, optional note), and track teacher acknowledgement. |
| **Fee Details** | View the linked child's annual fee, paid amount, balance due, payment due date, status (`Paid`, `Overdue`, `Due`), payment history, and school fee reminders. |
| **Homework Checklist** | Review approved homework assignments with due dates, open attached worksheets or Moodle resources, and toggle items between *Mark complete* and *Mark incomplete*. |
| **School Events & Extracurriculars** | RSVP (*Going* / *Not going*) to approved events, complete parent permission checkboxes when required, and browse/enrol/withdraw from capacity-limited extracurricular clubs. |
| **Student Growth & Communication** | View an enhanced *Overview* featuring circular progress rings for Academic progress and Attendance, inline progress rings on score/goal cards, and previous-to-latest score comparisons (`Previous → Latest`) in *Growth & performance*; export PDF progress reports; see teacher `Online` / `Offline` presence indicators in *Messages*; message teachers directly or reply in open class groups. |

<details>
<summary><strong>Explore Built-in Guided Demo Simulations (10 Interactive Walkthroughs)</strong></summary>

Classio includes a **Demo simulations** tab (`Classio-Next/feature/simulations.js`) that temporarily seeds clean practice state—without overwriting your regular demo data—and guides reviewers step by step across roles:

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

The Next.js and React shell loads the role views in `Classio-Next/feature/`. The browser stores demo records in local storage and uploaded files in IndexedDB. Signing in with different demo roles in the same browser lets reviewers follow a workflow from one role to another.

## Technology Stack

| Layer | Technology |
| :--- | :--- |
| Web application | Next.js, React, TypeScript, JavaScript feature modules, and CSS |
| Demo storage | Browser local storage and IndexedDB |
| Optional development storage | PostgreSQL and Next.js route handlers |
| Parent app and backend roadmap | Expo and Fastify |

## Getting Started

Use Node.js 22 or newer.

```sh
git clone https://github.com/Mints-ai/CLASSIO.git
cd CLASSIO/Classio-Next
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and choose a role on the sign-in page. See the [app README](Classio-Next/README.md) for build checks and optional PostgreSQL setup.

## Roadmap

- Add school accounts and server-enforced role permissions.
- Add Supabase when the company project is ready.
- Evaluate Fastify APIs and an Expo parent app.
- Connect live Moodle resources to the deployed app where required.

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

Use sample records only. The pre-filled sign-in credentials are for demonstrations. Local changes stay in that browser on that site address. Keep the same address and browser to revisit saved demo records.

## Contributing

Create a branch from `main` and open a pull request with the roles and workflows you checked. Run `npm run typecheck` and `npm run build` inside `Classio-Next/` before submitting.

## License

A repository-level license has yet to be established. The vendored PDF library has an [MIT license](Classio-Next/feature/vendor/pdf-lib-LICENSE.md).
