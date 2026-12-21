# CLASSIO Phase 3 foundation handover

**Integration checkpoint from 4 December 2026.** The pinned Phase 8 integration of `48227c6` into `1a62701` is accepted for the development milestone. The merge is open for review. Full operational authorization, Storage validation and production release remain separate. [Phase 8 handover](phase8-communications.md#development-integration-acceptance)

**`classio-dev` is the owner's personal Supabase development and testing project.** It holds synthetic fixtures for controlled validation. Production project ownership, configuration, data, permissions and deployment will be established separately.

## Start here

| Need | Reference |
| --- | --- |
| Environment variables and local setup | [Environment template](.env.example) and setup below |
| Complete application schema and ERD | [Database schema](database.md) |
| Staff identity, MFA, RLS and RPC contracts | [Authentication and authorization](security.md) |
| Mobile integration and remaining development | [Mobile contract and roadmap](mobile-roadmap.md) |
| Security evidence, review findings and pending cases | [Validation checkpoint](validation.md) |
| Phase 3.3 smoke test, fixture cleanup and team handoff | [Closeout checklist](phase33-closeout.md) |
| Phase 8 implemented workflows, verified scope and release requirements | [Phase 8 handover](phase8-communications.md) |
| Team ownership, migration review and staging | [Team workflow](team-workflow.md) |
| Shared Supabase migration history, mobile compatibility and release gates | [Schema reconciliation and release handover](supabase-schema-reconciliation.md) |

## Foundation and team integration

- Next.js App Router, React and TypeScript live under [Classio-Next](../../Classio-Next). Staff sign in through Supabase using individual accounts. The server resolves the school, active profile, active staff row and role. School administrators need verified MFA at AAL2. Teachers use the authorized teacher route at AAL1.
- `demo` mode preserves the existing school management, teacher and pupil workspaces and their browser-local workflows. The local dashboards cover classes and staff, pupils, timetable, attendance, approvals, lesson recaps, notices, messaging, observations, reports, fees and transport.
- `supabase` mode serves a verified staff shell with school, staff role and assurance level. Demo state and file endpoints are blocked in Supabase mode at both the proxy and route layers.
- The team snapshot adds current-year staff and roster views, admissions and enrolment notifications, attendance, timetable, manual fees, transport and assessments. Phase 8 adds invitation issuance and activation, live parent–teacher messaging, learning and notices approval, and private attachments. Workspace rendering and targeted isolation were verified where recorded. The full hosted family, messaging, learning and Storage workflows still need real-role validation. Browser-local demo messaging remains separate. [Phase 8 validation](validation.md#phase-8-development-acceptance-for-48227c6)
- The shared database foundation covers tenancy, staff and assignments, academic history, family links, invitations and device metadata. Optional prototype PostgreSQL under `Classio-Next/database` uses its own schema and serves development demo endpoints only.

## Demo reference and live UI parity

Use the existing demo UI as the visual and functional reference during live integration. Preserve layouts, Bento containers, dashboards, navigation, calendars, forms, modals, typography, spacing, responsive behavior and themes wherever applicable. Reuse the existing interface structure and interaction patterns when wiring live data. Avoid redesigns that are unrelated to backend requirements.

Compare the live staff and family workspaces against the demo on desktop and narrow screens in both themes. Review navigation and layout, calendar and timetable flows, forms and modals, and loading, empty and error states. The current checkpoint establishes neither full visual parity nor approval of design differences. [Parity and live validation checklist](phase33-closeout.md#subsequent-live-validation-and-visual-parity)

## Connect and run locally

1. Obtain access to the CLASSIO repository and the reviewed branch snapshot from the owner. Use Node.js 24 and npm to match this handover's verification.
2. Start in demo mode to review the existing UI. From the repository root, enter `Classio-Next`. Create `.env.local` from the template only if the file is absent.

   ```powershell
   Set-Location Classio-Next
   if (-not (Test-Path '.env.local')) {
     Copy-Item '../docs/handover/.env.example' '.env.local'
   }
   npm ci
   npm run dev
   ```

   Open [the local app](http://localhost:3000). The demo login exposes the fictional sample sign-in choices. The dashboards can run without a database. Use disposable browser profiles for demo data and for each staff role under test.

3. For live web development, ask the owner to provide access to a chosen development project and provision an individual test account for the appropriate role. For access to `classio-dev`, use the owner's explicit permission. A teammate can use a separate development project when validating migrations or needing an independent test tenant.
4. Get the project HTTPS URL and **publishable** key from that project's dashboard. In your own ignored `Classio-Next/.env.local`, set `NEXT_PUBLIC_CLASSIO_AUTH_MODE=supabase`, `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Restart the dev server and use `/login`. Check `git check-ignore Classio-Next/.env.local` from the repo root before staging. Keep the private environment file, any invitations, passwords, Auth cookies and TOTP material local.
5. Development staff provisioning requires an Auth account, one matching `user_profiles` row and a linked `school_staff` row with the same tenant and role. Both records and the school must be active. Follow the authorized project provisioning procedure. An administrator completes the authenticator enrollment or challenge after password sign-in. A teacher lands on `/teacher`. The worktree has no staff provisioning UI.
6. The project owner configures hosted Auth signup controls, callback allowlists and TOTP settings. Keep public and anonymous signup disabled for invite-only access. If a flow uses the Auth code callback, register the exact application callback such as `http://localhost:3000/auth/callback` for the approved development environment. Local `supabase/config.toml` is a reference and cannot change hosted configuration.

The operator restored **Supabase mode** after E11 and confirmed the staff smoke passed 7/7. Preserve the existing web dashboards, navigation and workflows during future backend integration. Teammates can run demo mode in their own checkout. See the [closeout checklist](phase33-closeout.md) before initiating live probes or changing fixtures in the personal project.
