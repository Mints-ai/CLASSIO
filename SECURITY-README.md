# CLASSIO security audit

Reviewed 2 December 2026 at commit `94a393449df72911b2391890041c59220777babf`.

**Keep this checkout limited to fictional demo data.** The review found 11 issues: 5 high, 4 medium, and 2 low. The main blockers for school use are missing access controls, shared pupil state, and browser-controlled school records. The optional PostgreSQL backend also allows anonymous writes and lacks storage quotas. The repository documents its current data as fictional.

## Findings

Severity reflects the impact on a public deployment or one that handles real school records. Each finding identifies the relevant configuration and what the source establishes.

| ID | Severity | Finding | Affected surface |
| --- | --- | --- | --- |
| CL-01 | High | Dashboard routes lack authentication and role authorization | Browser dashboard |
| CL-02 | High | Pupil identity is ignored and records persist across account switches | Browser dashboard |
| CL-03 | High | School records and audit history are controlled by the browser | Browser workflows |
| CL-04 | High | PostgreSQL routes allow anonymous access to persistent storage | PostgreSQL-backed API |
| CL-05 | High | Anonymous storage can exhaust database and server resources | PostgreSQL-backed API |
| CL-06 | Medium | Demo session expiry and logout are unenforced on the server | PostgreSQL-backed API |
| CL-07 | Medium | The file store accepts arbitrary content | PostgreSQL-backed API |
| CL-08 | Medium | Database defaults grant more access than the app needs | PostgreSQL deployment |
| CL-09 | Medium | Dashboard responses lack framing protections in repository configuration | Web deployment |
| CL-10 | Low | Origin and cookie security depend on ingress configuration | PostgreSQL-backed API behind a proxy |
| CL-11 | Low | Browser state can be corrupted or silently overwritten | Browser dashboard |

### CL-01 · Dashboard routes lack authentication and role authorization

The student, teacher, and management routes render their dashboards without a session or role check. The home page defaults to a student session when there is no saved session, and its role switch writes the selected role directly to browser storage. Staff sign-in checks the format of the email and the length of the password. The shared demo password is bundled into the client. Anyone with access to the site can open the staff interfaces. [Student route](Classio-Next/app/student/page.tsx#L7-L20) · [Teacher route](Classio-Next/app/teacher/page.tsx#L7-L20) · [Management route](Classio-Next/app/management/page.tsx#L7-L20) · [Home access and role switching](Classio-Next/app/auth-gate.tsx#L13-L26) · [Role switch handler](Classio-Next/app/auth-gate.tsx#L51-L66) · [Staff sign-in](Classio-Next/app/login-view.tsx#L60-L84) · [Demo accounts](Classio-Next/lib/auth.ts#L1-L11)

**Fix.** Require a verified server-side session for each protected route and authorize every protected read and mutation against that account's role and assignments. Remove prefilled credentials and unrestricted role switching from the school deployment. Host the fictional demo separately.

### CL-02 · Pupil identity is ignored and records persist across account switches

Student sign-in records a pupil ID. The portal renders the same fixed pupil profile and dashboard storage key for either student account. Dashboard data is stored by role in `localStorage`, while sign-out only clears the login keys. On a shared browser profile, a later visitor can inherit prior messages, absence notes, or staff dashboard edits. The checked-in fixtures are sample data. [Student sign-in](Classio-Next/app/login-view.tsx#L60-L72) · [Portal rendering](Classio-Next/app/portal.tsx#L30-L45) · [Student storage key](Classio-Next/app/components/student-dashboard/StudentDashboard.tsx#L65-L66) · [Student dashboard state](Classio-Next/app/components/student-dashboard/StudentDashboard.tsx#L129-L140) · [Fixed profile](Classio-Next/app/components/student-dashboard/data.ts#L14-L23) · [Dashboard persistence](Classio-Next/app/components/shared/useDashboardMemory.ts#L20-L44) · [Sign-out storage cleanup](Classio-Next/lib/auth.ts#L38-L45)

**Fix.** Resolve the school and pupil from a verified account on the server. Check the guardian-to-pupil relationship on every read. Keep sensitive records out of persistent browser storage and clear account-specific client caches on sign-out and account switch.

### CL-03 · School records and audit history are controlled by the browser

The family dashboard can set its displayed attendance to present or absent directly. The management dashboard updates approvals, payments, attendance, and activity history in browser state. These changes have no server-side authorization, durable transaction, or independently attributable audit record. Treating these values as school records would allow unverified attendance, fee, and approval changes and leave no reliable record of who made them. [Family attendance action](Classio-Next/app/components/student-dashboard/DrawersAndModals.tsx#L397-L415) · [Family attendance state](Classio-Next/app/components/student-dashboard/StudentDashboard.tsx#L212-L237) · [Approval, fee, and activity updates](Classio-Next/app/components/management-dashboard/ManagementDashboard.tsx#L305-L339) · [Management attendance update](Classio-Next/app/components/management-dashboard/ManagementDashboard.tsx#L884-L907)

**Fix.** Store authoritative school records on the server and expose specific operations with role and record-level checks. Let families submit absence reports and authorized staff change the official register. Record actor, timestamp, affected record, and change in a protected audit trail. Apply fee, approval, and attendance transitions transactionally.

### CL-04 · PostgreSQL routes allow anonymous access to persistent storage

The state endpoint issues a signed demo cookie without an account. When the database and signing secret are configured, the cookie grants read and write access to a snapshot and read, upload, replacement, and bulk deletion rights for files in that session's namespace. The API checks the snapshot revision and top-level object type. It has no record schema or role permissions. Session IDs scope queries to one namespace, and the review found no cross-session access by file ID alone. The documented `NEXT_PUBLIC_CLASSIO_STORAGE` setting is unused by the current routes and dashboards. [PostgreSQL setup instructions](Classio-Next/README.md#L22-L30) · [Session creation](Classio-Next/lib/session.ts#L12-L28) · [Snapshot handling](Classio-Next/app/api/demo/state/route.ts#L6-L46) · [File access](Classio-Next/app/api/demo/files/%5Bid%5D/route.ts#L8-L41) · [Bulk deletion](Classio-Next/app/api/demo/files/route.ts#L6-L13)

**Fix.** Disable the legacy routes by default and explicitly enable them only in an isolated demo environment. Use verified accounts and resource-level authorization for school APIs. Validate the fields and allowable changes for each operation.

### CL-05 · Anonymous storage can exhaust database and server resources

The application caps each snapshot at 2,000,000 bytes and each file at 20 MiB. It has no aggregate byte or file-count quotas, session issuance or write rate limits, or cleanup job for abandoned records. File handlers buffer complete files, and the application uses a pool of five database connections. A public deployment of the configured API can accumulate data indefinitely and face memory, connection, storage, and availability pressure. [Snapshot cap and persistence](Classio-Next/app/api/demo/state/route.ts#L24-L40) · [File cap and persistence](Classio-Next/app/api/demo/files/%5Bid%5D/route.ts#L25-L39) · [Body buffering](Classio-Next/lib/http.ts#L9-L23) · [Pool configuration](Classio-Next/lib/db.ts#L5-L13) · [Database schema](Classio-Next/database/schema.sql#L1-L15)

**Fix.** Enforce request rate and concurrency limits at ingress. Bound total storage and file counts per identity and globally. Set retention and automated cleanup. Use streaming storage for files, set resource timeouts, and monitor usage.

### CL-06 · Demo session expiry and logout are unenforced on the server

The demo cookie has a 30-day browser lifetime. Its signed value contains an ID and signature, and server validation checks no issue time, expiry, or revocation state. Dashboard sign-out clears the browser login but leaves the API cookie valid. A holder of a previously issued cookie can retain API access to that namespace after UI logout, and an old cookie retained outside the browser can remain valid while the signing key is accepted. [Cookie format and verification](Classio-Next/lib/session.ts#L4-L28) · [Dashboard sign-out](Classio-Next/app/auth-gate.tsx#L60-L67) · [Login cleanup](Classio-Next/lib/auth.ts#L38-L45)

**Fix.** Enforce session expiry on the server, rotate identifiers at sign-in and privilege changes, and invalidate the session and expire its cookie when the user signs out.

### CL-07 · The file store accepts arbitrary content

The upload handler checks that the supplied MIME type has the expected syntax, that the body is nonempty, and that its size is within the limit. It performs no content verification, format allowlisting, or malware screening. The download handler forces an attachment with `application/octet-stream` and `nosniff`, which reduces direct browser execution risk. The current dashboards contain no client integration that shares these uploads with other accounts. The downstream risk arises if untrusted stored files are handed to other users or opened by another application. [Upload checks](Classio-Next/app/api/demo/files/%5Bid%5D/route.ts#L25-L41) · [Download headers](Classio-Next/app/api/demo/files/%5Bid%5D/route.ts#L16-L21)

**Fix.** Allow only required formats and verify file contents before release. Quarantine and scan files where users exchange them. Keep forced downloads and isolate any future previews from the main application origin.

### CL-08 · Database defaults grant more access than the app needs

The example connection URL gives the app the same fixed credentials as the database role that Compose creates with superuser privileges on initialization. Compose binds PostgreSQL to loopback on the host, which limits exposure. Reusing this configuration in shared infrastructure increases the impact of credential disclosure or application compromise. For remote PostgreSQL, TLS and certificate verification depend on the supplied connection settings. [Example database URL](Classio-Next/.env.example#L1-L2) · [Compose database setup](Classio-Next/compose.yaml#L1-L12) · [Pool configuration](Classio-Next/lib/db.ts#L5-L13) · [PostgreSQL Docker image documentation](https://github.com/docker-library/docs/blob/master/postgres/content.md#postgres_user)

**Fix.** Use generated secrets and a dedicated runtime database role with only the grants the application needs. Use separate migration credentials, keep PostgreSQL on a private network, and require verified TLS for remote connections.

### CL-09 · Dashboard responses lack framing protections in repository configuration

The Next.js configuration contains no Content Security Policy or `X-Frame-Options` setting. The repository contains no ingress configuration that adds either header. If the deployment also omits them, another site can frame dashboard pages and overlay controls to induce unintended clicks. The current dashboard effects are local to the browser. Deployment headers remain unverified. [Next.js configuration](Classio-Next/next.config.mjs#L1-L12) · [Application layout](Classio-Next/app/layout.tsx#L12-L24)

**Fix.** Send a CSP with `frame-ancestors 'none'` or an explicit list of trusted origins. Add a compatible `X-Frame-Options` policy where appropriate. Verify the headers at the public ingress.

### CL-10 · Origin and cookie security depend on ingress configuration

The API rejects writes without an Origin header and rejects requests identified as cross-site. Without `CLASSIO_ORIGIN`, it constructs the allowed origin from the request host and protocol. The cookie's `Secure` flag also depends on the protocol seen by Next.js. A reverse proxy that forwards untrusted host values or terminates HTTPS without conveying the external scheme can weaken these controls or break valid requests. [Origin and cookie settings](Classio-Next/lib/session.ts#L19-L36) · [Reverse-proxy setup note](Classio-Next/README.md#L30)

**Fix.** Require a canonical HTTPS origin in deployed environments. Allow only expected hosts, control forwarded headers at the proxy, and require `Secure` cookies in HTTPS deployments. Keep the Origin and SameSite checks.

### CL-11 · Browser state can be corrupted or silently overwritten

The persistence hook shallow-merges parsed JSON into dashboard state without runtime validation. It writes the entire state after a delay and ignores write errors. Invalid saved values can break rendering, and stale state in another tab can replace a newer update. This affects local demo state. [Dashboard persistence](Classio-Next/app/components/shared/useDashboardMemory.ts#L12-L46) · [Example array reads](Classio-Next/app/components/management-dashboard/ManagementDashboard.tsx#L220-L231)

**Fix.** Validate and version persisted demo data, recover from malformed state, and surface save failures. Reconcile concurrent edits or detect stale writes before saving. Use server-side version checks for any authoritative data.

## Dependency checks

- Both `npm audit --json` and `npm audit --omit=dev --json` returned zero known advisories for the checked lockfile. The full lockfile contains 142 dependency entries. This result reflects the npm advisory data available at the time of the check.
- The lockfile pins Next.js `16.4.6`, React and React DOM `19.3.1`, and Sharp `0.35.5`. Vercel's `16.4.5` release lists its November security fixes, and the October image optimization advisory lists `16.4.1` as the first fixed version on the 16.x line. React's October server-component advisory lists `19.3.1` as a fixed version for the affected React Server Components packages. [Project lockfile](Classio-Next/package-lock.json#L1966) · [Next.js 16.4.5 release](https://github.com/vercel/next.js/releases/tag/v16.4.5) · [Next.js image optimization advisory](https://github.com/vercel/next.js/security/advisories/GHSA-2464-fhr4-w9xw) · [React Server Components advisory](https://github.com/react/react/security/advisories/GHSA-xqc2-xf4c-x3h3)
- The Compose file uses the floating `postgres:17` tag. The exact container image and its OS packages require an image-level scan of the deployed digest. [Compose image reference](Classio-Next/compose.yaml#L1-L4)

## Secret and source checks

- Pattern-scanned 181 distinct text blobs across 27 reachable commits for credential assignments, database URLs, private keys, and common token formats. The only matches retained after review were documented local database credentials and demo credentials. Pattern matching can miss custom formats and secrets outside reachable history.
- Current database queries use bound parameters. File responses use forced download headers, and JSON API responses declare `Cache-Control: no-store`. The Moodle route returns a setup status and makes no outbound request. The tracked sample PDF reported no JavaScript or form and produced a PDF syntax warning during metadata inspection. [Database queries](Classio-Next/app/api/demo/state/route.ts#L24-L42) · [File responses](Classio-Next/app/api/demo/files/%5Bid%5D/route.ts#L13-L21) · [JSON response helper](Classio-Next/lib/http.ts#L1-L5) · [Moodle route](Classio-Next/app/api/moodle/resources/route.ts#L1-L5) · [Sample PDF](Classio-Next/public/sample-fractions.pdf)
- Some setup guidance describes removed client modules and IndexedDB storage. The checked-in dashboards currently use browser local storage, and the PostgreSQL handlers remain present independently. [Architecture description](README.md#platform-architecture-wip) · [Application README](Classio-Next/README.md#source-layout) · [Current dashboard persistence](Classio-Next/app/components/shared/useDashboardMemory.ts#L12-L46)

## Coverage and remediation order

1. Keep real records out of the demo and disable public access to the PostgreSQL demo routes. Address CL-01 through CL-05 before handling school records.
2. Define server-side access rules for staff, guardians, pupils, and schools. Verify those rules for direct dashboard requests and every protected record operation.
3. Address session lifecycle, uploads, deployment headers, and database credentials before public school use. Verify the deployed image and rerun dependency checks in CI.

This was a static review of the tracked application, routes, database schema, configuration, dependencies, documentation, and public assets. Live behavior and production ingress settings remain unverified. Docker was unavailable for PostgreSQL runtime and container image checks.
