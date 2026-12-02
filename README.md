# Classio

Classio is a school portal prototype for Classes 1–4. It gives school administrators a view of daily operations, teachers a place to record learning and attendance, and families a dashboard linked to their child’s school ID.

**[Open the live demo](https://classroom-day-primary-demo.adithyadevshiphii.chatgpt.site/)** · [Run locally](#run-locally) · [App setup](Classio-Next/README.md) · [Security review](SECURITY-README.md)

The demo uses fictional records from Sunrise Public School. It’s designed for product reviews and walkthroughs.

## Explore the three workspaces

| Sign in as | What to try |
| --- | --- |
| **School Admin** | Open the school overview, review the sample approval queue, inspect classes and staff, and check the attendance and fee ledgers. |
| **Teacher** | Open the teaching timetable, mark a register, draft a lesson recap, browse teaching materials, or record an observation in **Student Growth**. |
| **Parents** | Choose **Anaya (CLASS-401)** or **Kabir (CLASS-402)** to see the child’s timetable, learning materials, homework, progress, attendance, fees, and activities. |

The demo sign-in fills in the sample account details for the selected role. The **Parents** option uses a pupil’s school ID as the account identifier. Both sample pupils are in Class 4A and use the same class timetable. Homework completion and observations are scoped to the selected pupil. Kabir has one sample attendance day and one sample homework assignment.

### Walkthrough · Share a teacher observation

1. Sign in as **Teacher**, open **Student Growth**, and choose **Add observation** for Kabir.
2. Add a title, a classroom observation, and an optional next step. Select **Add to the support tracker** if you want to track follow-up.
3. Preview the family view and select **Save draft**. Then select **Share with parents** beside the saved observation.
4. In the same browser, sign in as **Parents → Kabir (CLASS-402)** and open **Progress**. The shared observation appears under **Latest teacher updates**. A support item also appears in **Support tracker**.
5. Sign in as **Anaya (CLASS-401)** to see her own progress view. Use **Remove from parent view** in the teacher workspace to withdraw a shared observation.

## Run locally

Use **Node.js 22 or newer** and npm.

```bash
git clone https://github.com/Mints-ai/CLASSIO.git
cd CLASSIO/Classio-Next
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and choose a demo role. This setup uses browser storage and requires no database.

```bash
npm run typecheck
npm run build
npm start
```

Run `npm start` after building to serve the production bundle locally. See the [app setup guide](Classio-Next/README.md) for optional PostgreSQL development.

## How it fits together

| Path | Purpose |
| --- | --- |
| [`Classio-Next/app/`](Classio-Next/app/) | Next.js App Router, demo sign-in, and React dashboards for the three roles |
| [`Classio-Next/app/components/shared/`](Classio-Next/app/components/shared/) | Shared navigation, dashboard persistence, and pupil observation data |
| [`Classio-Next/app/api/`](Classio-Next/app/api/) | Experimental demo storage routes and a Moodle resource placeholder |
| [`Classio-Next/lib/`](Classio-Next/lib/) | Demo account handling and server utilities |
| [`Classio-Next/database/`](Classio-Next/database/) | PostgreSQL schema for local development |

The frontend uses **Next.js 16**, **React 19**, **TypeScript**, **Tailwind CSS 4**, and **Lucide** icons. Dashboard changes and shared observations are saved in the browser. Use the same browser and site address when walking through different roles. Separate devices have separate demo data.

## Project status

The role dashboards and teacher-to-family observation flow are ready to demo. Before any school pilot, Classio needs server-side accounts and permissions, durable school and pupil records, and a verified guardian-to-pupil relationship. Other planned work includes editing saved observations, installable web app support, and a live Moodle integration.

Use fictional data in the demo and local prototype. For the repository’s security audit and its reviewed commit, see [SECURITY-README.md](SECURITY-README.md).

## Contributing

Create a branch from `main`. Run the type and build checks above, then describe the roles and workflows you tested in your pull request. For changes to family views, check both demo pupils and a narrow viewport.
