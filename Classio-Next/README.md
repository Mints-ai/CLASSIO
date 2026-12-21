# Classio application setup

See the [project README](../README.md) for the workspace overview and architecture.

## Local development

Use **Node.js 22 or newer**. Run the commands below from `Classio-Next/`.
Choose a mode before starting. For a browser demo, set this line in
`.env.local` and preserve any other local settings.

```dotenv
NEXT_PUBLIC_CLASSIO_AUTH_MODE=demo
```

For authenticated school workflows, use the [Supabase settings](#live-supabase-mode-two-role-staff-pilot) instead.
A missing or invalid mode stops the app from loading.

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Demo mode uses browser storage.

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
on pushes to `main`, pull requests targeting `main`, and manual dispatch.
Push runs test the pushed tip and check whitespace in the aggregate diff from
the previous tip. If a push creates `main`, the check compares against an empty
tree. Pull request runs test GitHub's proposed merge result and check whitespace
against the PR base. Manual runs check the selected commit against its first
parent, or the empty tree for a root commit.

Use Node.js 24.24.0 and Bash in a clean checkout without private environment
files to reproduce the checks. From the repository root, replace
`BASE_COMMIT` with the pre-push tip or PR base. For manual dispatch, run
`git show --check --format= --diff-merges=first-parent HEAD --`.

```bash
git diff --check BASE_COMMIT HEAD --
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

The optional PostgreSQL endpoints serve demo state and files in explicit demo mode. Live school records use the separate Supabase migrations.

1. Start PostgreSQL with `docker compose up -d db`.
2. Add `DATABASE_URL` and `CLASSIO_SESSION_SECRET` to `.env.local` alongside the demo mode setting. Generate the secret using the command below.
3. If using an existing PostgreSQL database, apply [database/schema.sql](database/schema.sql). Docker Compose applies it when creating a new database volume.
4. Restart the development server. When a reverse proxy changes the origin seen by Next.js, set `CLASSIO_ORIGIN` to the public scheme and host.

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

The Moodle endpoint currently returns a configuration-required status. See the [security review](../SECURITY-README.md) for deployment considerations.


## Admissions and enrolment notifications

In the browser demo, use **School Management → Admissions** to record an application, offer a place and
confirm enrolment. Alternatively, add a pupil through **Pupils & Guardians**.
Both paths create an enrolment record, update the directory and notify the
assigned class teacher. The pupil appears in the teacher's register with
attendance initially unmarked. Only actual enrolments generate alerts.

Local sessions share updates across roles in the same browser. The hosted
demo additionally supports new notification syncing across sessions signed in
to the same ChatGPT account. The server stores only teacher-relevant fields
and isolates records by account; it does not sync fee balances or internal
admission notes. Existing local records are not migrated automatically.
Use fictional pupil data only. Authenticated staff accounts and school-scoped records use Supabase mode.

## Hosted demo build

The Worker adapter is included for the hosted demo, without a personal Site
project ID or credentials. Configure the deployment's own Site identity and
D1 binding (`DB`), and apply the schema in `drizzle/`. Run
`npm run build:sites` to generate the Worker bundle under `dist/server/`.
The standard Next.js development and production build commands remain unchanged.

## Live academic workspaces

In Supabase mode the verified staff workspace reads the current academic
year, classes, teacher assignments and active pupil enrolments directly
using the signed-in staff session. Administrators at AAL2 can view the
school-wide staff and class directory; teachers see their own assignments
and class rosters. The live workspace reports failed reads without substituting demo records.
Use Refresh records to reload the database. The staff workflows below
support authorized updates. Deploy live mode with a Next.js server.

## Live Supabase mode (two-role staff pilot)

Set these environment variable names in your local or approved hosting environment:

```dotenv
NEXT_PUBLIC_CLASSIO_AUTH_MODE=supabase
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
```

Do not commit environment files, service-role keys, or login credentials.

The default Supabase deployment is a **two-role staff pilot**. School
administrators require `aal2` MFA. Teachers use their assigned classes.
[Family modules](#family-learning-and-messages) require separate opt-in and a
family-enabled database.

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

Staff invitation delivery requires migrations through `202612150002` plus the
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
`/mfa`, `/management`, `/teacher`, and `/staff/invite` for staff). The family callback is documented below.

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

## Family onboarding

Choose the smallest setup that covers the intended users. All family flags
default to `false` and are read on the Next.js server.

| Deployment | Database pilot setting | Server configuration |
| --- | --- | --- |
| Staff only | `true` | Leave all family flags off. |
| Existing verified families | `false` | Enable one or more [family modules](#family-learning-and-messages). Leave onboarding off. |
| New invitations and child-link management | `false` | Enable at least one module and `CLASSIO_FAMILY_ONBOARDING_ENABLED`. Configure email delivery below. |

Leave `CLASSIO_FAMILY_ONBOARDING_ENABLED=false` for the staff pilot. For an approved
family installation, use Supabase mode, a database where `is_staff_only_pilot_mode()`
returns false, and at least one family module below. Configure all five server-only
staff invitation settings above. Family invitations reuse the same SMTP transport,
canonical app origin and Supabase Auth administration client. Keep public signup off.
Allow the app origin with both `/auth/callback?next=/family/invite` and
`/auth/callback?next=/student` in Supabase Auth. Configure verification emails
for links or email codes. Set `CLASSIO_FAMILY_ONBOARDING_ENABLED=true` and restart.

1. In **Management → Families**, an AAL2 administrator checks the guardian's
   authorization and selects the enrolled pupil. Use **Link additional child**
   for an existing family and verify that relationship separately.
2. **Email invitation** creates a pending relationship and a 48-hour code.
   The server provisions an unconfirmed Auth identity if needed. Existing
   accounts retain their credentials. The school email contains the code and
   activation address. The database stores only the code hash.
3. At `/family/invite`, enter the invited email and code. Open the verification
   link in the same browser and paste the school code again, or use the email
   OTP. Select **Activate family account**. Check the correct child appears.
4. Sign out and request a fresh email at `/student` to regain access. If access
   to the mailbox is lost, ask the school to review the relationship.

SMTP acceptance does not guarantee inbox delivery. If delivery is uncertain,
refresh family records and reissue the pending invitation. Reissuing invalidates
the previous code. Revoking an unused invitation blocks activation. Revoke a
verified child link to remove access. A failed send can leave an unconfirmed
Auth identity without pupil access. The application flags control routes and
navigation. Database policies and the pilot setting govern direct RPC access.

### Staging checks

Use synthetic records and separate administrator and guardian browser sessions.

| Action | Expected result |
| --- | --- |
| Open Management as an MFA-verified administrator, then as a teacher. | Only the administrator sees **Families**. |
| Invite a new recipient and reissue before activation. | The replacement arrives by email. The earlier school code fails. |
| Activate with the invited email and latest code. | The correct pupil appears at `/student`. Reusing the code fails. |
| Sign out, then request a new sign-in email. | The guardian returns to the linked pupil without another school invitation. |
| Link a second child, verify the link, then revoke it. | The child appears only after verification and disappears after revocation and refresh. |
| Repeat in the staff-only pilot. | Family sign-in, activation and the Families tab stay unavailable. |

The [local SQL suite](../supabase/tests/19_family_onboarding_test.sql) covers
invitation lifecycle checks. Hosted email and browser sessions require a separate rehearsal.

## Family learning and messages

For read-only parent attendance in an approved family-enabled environment, set
`CLASSIO_PARENT_ATTENDANCE_ENABLED=true` on the Next.js server and open
`/student`. The route requires the database's `is_staff_only_pilot_mode()`
to return false before offering a sign-in link for existing accounts. Approve
the test origin's `/auth/callback?next=/student` in the Auth redirect allowlist.
Keep the opt-in unset for the two-role staff pilot.

Use an active family account with a verified pupil link. New families require
[family onboarding](#family-onboarding). The sign-in email cannot create an account.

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

## Database verification

Compare the target migration ledger and deployed policies with the
[staging worksheet](../docs/handover/staging-recovery-and-scenarios.md).
Apply missing [migrations](../supabase/migrations/) in order. Local files
and historical handover notes cannot confirm a hosted database's current state.

The [SQL checks](../supabase/tests/) span 01 through 19. File 03 describes
live Auth and concurrency testing. Run executable suites with synthetic
fixtures in an isolated environment. See the [current verification results](../README.md#verification)
for the exact subset exercised locally.
