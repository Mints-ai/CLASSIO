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
