# Classio Next

School portal prototype for Classes 1–4 with school management, teacher and parent views. The demo uses fictional school data.

## Run locally

Use Node.js 22 or newer. In this folder, run:

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Sign in with the pre-filled School Admin, Teacher or Student demo credentials. Sign out to switch roles. Demo records use browser local storage, and uploaded files use IndexedDB. Keep the same browser and site address to see saved changes. Moodle uses sample content locally.

```sh
npm run typecheck
npm run build
npm start
```

## Optional PostgreSQL development mode

Browser storage is the default. To try the existing PostgreSQL mode, start the database with `docker compose up -d db`, copy `.env.example` to `.env.local`, and add `NEXT_PUBLIC_CLASSIO_STORAGE=postgres`. Generate a session secret with the command below and store it as `CLASSIO_SESSION_SECRET` in `.env.local`.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Restart or rebuild the app after changing the storage mode. If using an existing PostgreSQL instance, apply `database/schema.sql` and set `DATABASE_URL` to its connection string. If a reverse proxy changes the origin seen by Next.js, set `CLASSIO_ORIGIN` to the public scheme and host.

## Source layout

- `app/` contains the React shell and optional PostgreSQL route handlers.
- `feature/` contains schedules, attendance, student growth, fees, materials, messages, events, clubs and simulations.
- `lib/` contains the storage connection used by the demo.
