# Classio

School portal prototype for Classes 1–4 with school management, teacher and parent views. This migration moves the app into Next.js and React while keeping the existing screens, styles and workflow logic.

## Run locally

Install Node.js 22 or newer and Docker Desktop. In this folder, run:

```sh
npm ci
docker compose up -d db
```

Copy `.env.example` to `.env.local`. Run the command below and paste the output into `CLASSIO_SESSION_SECRET` in `.env.local`. Keep the same secret across restarts to retain access to existing demo sessions.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
npm run dev -- --hostname 127.0.0.1
```

Open http://127.0.0.1:3000. If using an existing PostgreSQL instance, apply `database/schema.sql` and set `DATABASE_URL` to your connection string. For a reverse-proxy setup where Next.js sees a different origin, set `CLASSIO_ORIGIN` to the public scheme and host.

Run `npm run typecheck` and `npm run build` to validate the code. Run `npm start` after building.

## How it works

- `app/` contains the React shell and TypeScript endpoints.
- `feature/` contains the existing schedules, attendance, growth records, materials, messages, events, clubs and simulations. These JavaScript modules mount into the React shell and use the new persistence layer.
- PostgreSQL stores demo snapshots and uploaded files. A signed, browser-specific cookie keeps demo sessions separate. Each snapshot includes a revision number so an older tab cannot silently overwrite newer data.
- A first run can import the previous prototype's browser records from the same origin. Older uploaded files are migrated when opened, if available in that browser. The hosted prototype lives at a different origin, so its browser data is separate.
- The role switcher is for fictional demo data. This version has no school account login or server-enforced teacher and parent permissions. Use sample data only.
- Moodle uses sample content. Live Moodle still needs an authenticated server connection.
- Fastify and the Expo parent app are later stages.

To stop PostgreSQL while keeping its data, run `docker compose stop db`.
