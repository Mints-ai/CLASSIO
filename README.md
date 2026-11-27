# Classio

A school portal prototype for Classes 1–4, with separate views for teachers, families and school management.

## Run locally

Requires Node.js 22 or newer.

```sh
npm run dev
```

Open http://127.0.0.1:4173. Use the role selector in the header to switch between the three views.

## What to try

- Teachers can manage class materials, check timetables and record pupil progress.
- Families can view attendance, learning updates and approved progress records.
- School management can review posts, manage events and track extracurricular sign-ups.
- Demo simulations walk through common workflows with sample data.

The prototype uses fictional school records and browser storage. The role selector is for demonstrations. The local setup uses sample Moodle content.

Run `npm run build` to package the site assets and worker under `dist/server`.
