# Classio application setup

See the [project README](../README.md) for the live demo and walkthroughs.

## Development

Use Node.js 22 or newer. From `Classio-Next/`, run:

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The demo UI uses browser storage. Select **School Admin**, **Teacher**, or **Parents** at sign-in. The parent view supports Anaya (`CLASS-401`) and Kabir (`CLASS-402`).

```bash
npm run typecheck
npm run build
npm start
```

## Optional PostgreSQL route development

The PostgreSQL routes can be tried locally with sample data. They are separate from the browser-backed dashboard workflows.

1. Start the local database with `docker compose up -d db`.
2. Copy `.env.example` to `.env.local` and set `DATABASE_URL` and `CLASSIO_SESSION_SECRET`. Generate a random development secret with the command below.
3. If using an existing database, apply [database/schema.sql](database/schema.sql). The Compose database applies it on first initialization.
4. Restart the dev server. If using a reverse proxy that changes the origin seen by Next.js, set `CLASSIO_ORIGIN` to the public scheme and host.

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

The local Moodle route reports that setup is required. For prototype limits, see the [security audit](../SECURITY-README.md).
