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

On Windows, if Turbopack fails during CSS worker builds, use `npx next build --webpack`.

Run the offline Node.js unit and integration suite from `Classio-Next/`:

```bash
node --import ./tests/register-loader.mjs --test tests/*.test.mjs tests/phase33/*.test.mjs
```

Run `npm start` after building to serve the compiled application locally.

### Offline verification in GitHub Actions

The [Offline verification workflow](../.github/workflows/offline-ci.yml) runs
on pull requests targeting `main` and supports manual dispatch. Pull request
runs test GitHub's proposed merge result and check whitespace against the PR
base. Manual runs test the selected revision and check that commit for
whitespace errors.

Use Node.js 24.24.0 and Bash in a clean checkout without private environment
files to reproduce the checks. From the repository root, replace
`BASE_COMMIT` with the commit you are comparing against. For the manual
dispatch equivalent, use `git show --check --format= HEAD` instead.

```bash
git diff --check BASE_COMMIT HEAD
cd Classio-Next
export NEXT_PUBLIC_CLASSIO_AUTH_MODE=supabase
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:1
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_offline_ci
export NEXT_TELEMETRY_DISABLED=1
npm ci --no-audit --no-fund
node --import ./tests/register-loader.mjs --test tests/*.test.mjs tests/phase33/*.test.mjs
npm run typecheck
npm run build
```

The workflow uses a placeholder key and a loopback URL for build-time
configuration. Its test selection uses local fixtures and mocks. Hosted
Supabase, live Auth probes, and database and SQL integration are outside its
scope. Package installation needs registry access, and the production build
fetches the existing Google Font. The workflow does not use repository secrets
or persist checkout credentials.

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

## Live Supabase mode (two-role staff pilot)

Set these environment variable names in your local or approved hosting environment:

```dotenv
NEXT_PUBLIC_CLASSIO_AUTH_MODE=supabase
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
```

Do not commit environment files, service-role keys, or login credentials.

Live `supabase` mode operates strictly as a **two-role staff pilot** (`school_admin`
with enforced `aal2` MFA, and `teacher`):

- **Staff provisioning and verified invites** (`/api/v1/roster`, `/api/admin/staff/invitation`, `/staff/invite`):
  Direct Auth user linking and direct `school_staff` table writes are disabled
  in both API handlers and the database. New staff accounts must be provisioned
  unlinked and activated by redeeming a verified one-time invitation token on
  `/staff/invite` with a matching confirmed email address. From the staff roster,
  an AAL2 administrator sends, retries, reissues or revokes an invitation. After
  opening the email, new accounts confirm explicitly and choose a password.
  Existing accounts sign in with their existing password. Reopen the latest
  email after an interruption. If verification expired or the original session
  was lost before choosing a password, ask an administrator to reissue it.
- **Roster, attendance & recaps (`/api/v1/roster`, `/api/v1/attendance`, `/api/v1/recaps`)**:
  All roster mutations, atomic versioned class attendance registers (with
  retained drafts that preserve their original `base_version`, preserve newer
  unsaved local edits across refreshes, and require explicit reconciliation or
  discard after conflicts, plus correction audit history), and lesson recap
  drafts/replacements/reviews go through server-authorized `/api/v1` endpoints.
  Replacing an approved recap keeps the last approved version live until AAL2
  management approves the replacement and atomically archives the older post.
- **Two-role boundary enforcement**: `/student`, `/family/invite`, family
  shell tabs, and direct Supabase family/guardian/messaging tables and RPCs are
  blocked when `staff_only_pilot` is enabled (the default in `202612090004`).
- **Demo isolation**: Demonstration mode (`NEXT_PUBLIC_CLASSIO_AUTH_MODE=demo`)
  remains separate and preserves all three demo workspaces.

Staff invitation delivery requires B1 and migration `202612150002` plus the
following server-only environment settings on the Next.js runtime:

| Variable | Required value |
| --- | --- |
| `CLASSIO_STAFF_AUTH_SECRET` | Supabase server secret for the same project as the configured public URL. |
| `CLASSIO_STAFF_INVITATION_KEY` | 32 random bytes encoded as 64 hex characters. Keep it stable across instances and retain it across retries. |
| `CLASSIO_STAFF_APP_ORIGIN` | Canonical HTTPS app origin. A loopback HTTP origin is supported for local testing. |
| `CLASSIO_STAFF_SMTP_URL` | Authenticated SMTP endpoint. Use `smtps://` or STARTTLS via `smtp://`. Use loopback Mailpit for isolated local testing. |
| `CLASSIO_STAFF_MAIL_FROM` | Approved sender address. |

Keep public and anonymous signup disabled. The email links contain one-time
proofs in the URL fragment. Keep those links and request bodies out of logs.
The application tracks delivery attempts and stores only the hash of its
invitation token. A repeated request ID reuses the invitation and avoids sending
again after recorded success. An ambiguous SMTP disconnect can still deliver a
duplicate message. Use the latest email. Rotating the invitation key requires
reissuing pending invitations that still need a delivery retry.

Configure the Supabase Auth redirect allowlist for the approved server origin's
`/auth/callback` route (with internal redirects restricted to `/`, `/login`,
`/mfa`, `/management`, `/teacher`, and `/staff/invite`).

### Staff password recovery

Apply `202612150003_staff_password_recovery.sql` after the invitation activation
migration. Reuse the server-only Auth secret, invitation key, and canonical app
origin above. Add the exact `<app-origin>/staff/recovery/callback` URL to the
Supabase Auth redirect allowlist. Use the provider's password-recovery email and
SMTP configuration. Public and anonymous signup must stay disabled. Open the
link in the same browser that requested it. The request window is 15 minutes,
and the verified reset window is 10 minutes, subject to the provider's shorter
token expirations. Redact the callback query string and recovery request bodies
from application, proxy, and observability logs.

The CLASSIO route returns the same request acknowledgment for eligible, unknown,
inactive, and throttled addresses. It applies a shared 20-request-per-minute
budget and a 90-second recipient cooldown, keyed by an HMAC of the normalized
address. Use edge abuse controls for sustained floods. Administrators need a
verified TOTP factor to use self-service recovery. An administrator who lost all
verified factors follows the [assisted MFA procedure](../docs/handover/staff-mfa-recovery.md).

The recovery session uses a separate encrypted, HttpOnly cookie scoped to the
recovery routes. A successful reset revokes refresh sessions globally, clears
the browser session, and requires a fresh password login. Already issued access
JWTs can remain usable until expiry on endpoints that check JWTs alone. Confirm
the hosted JWT lifetime and session behavior before release.

The eligibility and rate-limit rules apply to CLASSIO's route. Direct requests
to Supabase Auth still follow the provider's own recovery rules and limits. The
provider's password-update endpoint enforces verified MFA independently where
configured. A provider-wide eligibility rule requires a separately reviewed
change that preserves parent authentication. Verify the hosted provider's MFA,
password policy, email delivery, link-scanner behavior, and session invalidation
before releasing recovery.

For read-only parent attendance in an approved family-enabled environment, set
`CLASSIO_PARENT_ATTENDANCE_ENABLED=true` on the Next.js server and open
`/student`. The route requires the database's `is_staff_only_pilot_mode()`
to return false before offering a sign-in link for existing accounts. Approve
the test origin's `/auth/callback?next=/student` in the Auth redirect allowlist.
Keep the opt-in unset for the two-role staff pilot.

### Family learning and messages

Apply migrations through `202612170001_assigned_teacher_message_receipts.sql`
before enabling these modules. Use a family-enabled staging database with
synthetic users first. Keep the staff-only deployment unchanged.

Each Next.js server setting defaults to false. Set only the required modules
to `true` and restart Next.js. The existing sign-in callback above also applies
when attendance is disabled.

- `CLASSIO_FAMILY_LEARNING_ENABLED` enables Learning on `/student`. Families
  can respond to approved posts and download authorized private attachments.
- `CLASSIO_FAMILY_MESSAGING_ENABLED` enables Messages on `/student` and
  `/teacher`. Only assigned teachers and verified families can participate.
  Reassignment also affects previously opened threads.

These flags control navigation. The database enforces access separately.
Sent means the database accepted the message. Delivered means the other
participant's app fetched the message in the selected conversation and
acknowledged it. It does not prove that a person read it.

For staging verification, open two independent sessions. Send a message
from a teacher, open the thread as the linked family and verify the receipt
after refresh. Reply and repeat in reverse. Change pupils and verify no
conversation or post carries over. Approve a notice with a private file,
download it as the linked family, then revoke the link and verify that
refresh removes access and that a fresh file request fails. Check an
unrelated school and the staff-only deployment separately.

In `classio-dev`, migrations through `202612090002` are applied while
`202612090003_pilot_invites_register_recaps.sql` and forward migration
`202612090004_pilot_hardening_and_boundaries.sql` remain to be applied after
reconciling your target project's migration ledger. Automated SQL verification
suites live under [`supabase/tests/`](../supabase/tests/) (`01`–`14`, including
`11_staff_transfers_rollover_test.sql`, `12_complete_school_workflows_test.sql`,
`13_pilot_invites_register_recaps_test.sql`, and
`14_pilot_hardening_and_boundaries_test.sql`). See the
[phase 5 checkpoint](../docs/handover/phase5-integration.md),
[phase 6 timetable](../docs/handover/phase6-timetable.md),
[phase 7 operations](../docs/handover/phase7-operations.md), and
[phase 8 communications](../docs/handover/phase8-communications.md). Do not
re-run already-applied migrations; reconcile the migration history first. A
standard Next.js deployment is required, not the static hosted demo build.
