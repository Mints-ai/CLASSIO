# Classio application setup

See the [project README](../README.md) for the workspace overview and architecture.

## Local development

Use **Node.js 22 or newer**. From `Classio-Next/`, run:

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The application uses browser storage by default.

## Build and verify

```bash
npm run typecheck
npm run build
npm start
```

Run `npm start` after building to serve the compiled application locally.

## PostgreSQL development

The PostgreSQL endpoints can be exercised locally. The workspace UI stores its local state in the browser.

1. Start PostgreSQL with `docker compose up -d db`.
2. Copy `.env.example` to `.env.local`. Set `DATABASE_URL` and generate a value for `CLASSIO_SESSION_SECRET` using the command below.
3. If using an existing PostgreSQL database, apply [database/schema.sql](database/schema.sql). Docker Compose applies it when creating a new database volume.
4. Restart the development server. When a reverse proxy changes the origin seen by Next.js, set `CLASSIO_ORIGIN` to the public scheme and host.

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

The Moodle endpoint currently returns a configuration-required status. See the [security review](../SECURITY-README.md) for deployment considerations.


## Admissions and enrolment notifications

In **School Management → Admissions**, record an application, offer a place and
confirm enrolment. Alternatively, add a pupil through **Pupils & Guardians**.
Both paths create an enrolment record, update the directory and notify the
assigned class teacher. The pupil appears in the teacher's register with
attendance initially unmarked. Only actual enrolments generate alerts.

Local sessions share updates across roles in the same browser. The hosted
demo additionally supports new notification syncing across sessions signed in
to the same ChatGPT account. The server stores only teacher-relevant fields
and isolates records by account; it does not sync fee balances or internal
admission notes. Existing local records are not migrated automatically.
Separate production teacher accounts and school-wide access controls still
need the production backend. Use fictional pupil data only.

## Hosted demo build

The Worker adapter is included for the hosted demo, without a personal Site
project ID or credentials. Configure the deployment's own Site identity and
D1 binding (`DB`), and apply the schema in `drizzle/`. Run
`npm run build:sites` to generate the Worker bundle under `dist/server/`.
The standard Next.js development and production build commands remain unchanged.

## Phase 4 — live academic read views

In Supabase mode the verified staff workspace reads the current academic
year, classes, teacher assignments and active pupil enrolments directly
using the signed-in staff session. Administrators at AAL2 can view the
school-wide staff and class directory; teachers see their own assignments
and class rosters. These views are read-only and do not substitute fictional
data on error. The existing demo workflows remain separate. Use Refresh
records to re-read the current database.

The hosted Classio app requires a server-capable Next.js deployment for
Supabase mode; use the standard Next.js build rather than the static
demo export. SQL migration changes are not required for these read views.

## Live Supabase mode (phases 5–8)

Set these environment variable names in your local or approved hosting environment:

```dotenv
NEXT_PUBLIC_CLASSIO_AUTH_MODE=supabase
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
```

Do not commit environment files, service-role keys, or login credentials. The
school admin retains MFA; teachers and verified families use RLS-scoped reads.
School administrators manage admissions, timetables, fees, routes and reports;
teachers receive enrollment notices and record attendance, boarding and scores.
Verified parents with existing accounts see only their linked current child's
timetable, attendance, fee balance, transport and results. Live mode also includes
verified family invitations, private parent–teacher messages, approved homework,
learning materials, notices, activities, events and private PDF/video storage.
Configure the Supabase
Auth redirect allowlist for the approved server origin's /auth/callback route.
The demonstration mode remains separate and is never substituted for failed live
queries.

The five operational and communications migrations were applied manually to
classio-dev. See
the [phase 5 checkpoint](../docs/handover/phase5-integration.md),
[phase 6 timetable](../docs/handover/phase6-timetable.md), and
[phase 7 operations](../docs/handover/phase7-operations.md), and
[phase 8 communications](../docs/handover/phase8-communications.md). Do not re-run
already-applied migrations; reconcile the migration history first. A standard
Next.js deployment is required, not the static hosted demo build.
