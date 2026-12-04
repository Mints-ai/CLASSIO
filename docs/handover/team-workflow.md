# Team development and migration workflow

## Work from the reviewed snapshot

1. Wait for owner approval and an agreed way to share the foundation follow-up. Reconcile the known remote changes and rerun affected tests before sharing. Give each teammate repository access and a scoped development account. Share the project origin and publishable configuration through the approved team channel. Keep account enrollment and private credentials individual. [Closeout and remote review](phase33-closeout.md)
2. Use separate feature branches for web, backend migrations and mobile follow-up. Coordinate shared contract changes with the CLASSIO owner. A mobile change that needs schema, RPC or policy work should reference the corresponding CLASSIO change and its migration baseline.
3. Prefer synthetic data and isolated development environments. Check demo and Supabase modes independently. For changes affecting authorization, exercise the real user token path with at least two schools, correct and incorrect class/child relationships, AAL1/AAL2 and relevant lifecycle changes. Record positive controls and separate empty RLS results from permission errors and missing fixtures.
4. Keep environment files, fixture exports, Supabase project-link metadata containing local details, generated build output, browser recordings and tokens out of staging. Review exact paths and content before sharing.

## Forward migration process

- Keep the three Phase 3 foundation migrations immutable. The newer remote contains three additional files whose hosted status was not verified during closeout. Create a new timestamped migration under `supabase/migrations/` for each reviewed schema, trigger, policy or RPC change. Review tenant-aware relationships, lifecycle constraints, grants and indexes together.
- Reconcile the target project's migration ledger before any apply. Record discrepancies between the repository and hosted history for owner review. Never infer hosted readiness from the local `config.toml` or from successful web login. Test changes against a clean local or isolated development database and, when applicable, a copy representing the previous deployed shape.
- Treat [the development seed](../../supabase/seed/dev_seed.sql) as synthetic foundation test data. Do not use it as the existing personal project's staff-account provisioning workflow. Use [the SQL tests](../../supabase/tests) with isolated fixtures and supplement policy tests with actual authenticated sessions when validating hosted access.
- Agree who applies a migration, the precise target and applied versions, validation checks and recovery procedure. Use the team-approved Supabase CLI or an explicitly reviewed operator procedure. Never run the legacy bridge as automatic setup. It is conditional on verified legacy state and a reviewed backup plan.
- Refresh shared API types after contract changes. The current [web type definitions](../../Classio-Next/lib/types/database.ts) are a small hand-maintained staff-auth subset. The migration chain is authoritative for complete schema and RPC signatures.

## Historical interim staging

The allowlist below was used for the reviewed interim checkpoint. See the [Phase 3.3 closeout checklist](phase33-closeout.md) for the proposed foundation follow-up.

Run in PowerShell from the **CLASSIO repository root**. The explicit allowlist covers the reviewed Phase 3 implementation, test sources and handover. The ignored local environment and fixture JSON are outside the list. First use dry-run, then stage and review only after approval.

```powershell
git status --short --untracked-files=all
git check-ignore Classio-Next/.env.local Classio-Next/tests/phase33/.env.fixtures.json

$phase3Paths = @(
  '.gitignore'
  'Classio-Next/app/api/auth/logout/route.ts'
  'Classio-Next/app/api/demo/files/[id]/route.ts'
  'Classio-Next/app/api/demo/files/route.ts'
  'Classio-Next/app/api/demo/state/route.ts'
  'Classio-Next/app/auth/callback/route.ts'
  'Classio-Next/app/components/shared/LiveStaffShell.tsx'
  'Classio-Next/app/components/shared/ServiceUnavailableView.tsx'
  'Classio-Next/app/login-view.tsx'
  'Classio-Next/app/login/demo-login-gate.tsx'
  'Classio-Next/app/login/page.tsx'
  'Classio-Next/app/management/management-client.tsx'
  'Classio-Next/app/management/page.tsx'
  'Classio-Next/app/mfa/mfa-client.tsx'
  'Classio-Next/app/mfa/page.tsx'
  'Classio-Next/app/page.tsx'
  'Classio-Next/app/student/demo-student-page.tsx'
  'Classio-Next/app/student/page.tsx'
  'Classio-Next/app/teacher/page.tsx'
  'Classio-Next/app/teacher/teacher-client.tsx'
  'Classio-Next/lib/auth/logout-handler.ts'
  'Classio-Next/lib/auth/mfa-helpers.ts'
  'Classio-Next/lib/auth/redirect.ts'
  'Classio-Next/lib/auth/server-auth.ts'
  'Classio-Next/lib/supabase/client.ts'
  'Classio-Next/lib/supabase/config.ts'
  'Classio-Next/lib/supabase/proxy.ts'
  'Classio-Next/lib/supabase/server.ts'
  'Classio-Next/lib/types/database.ts'
  'Classio-Next/package-lock.json'
  'Classio-Next/package.json'
  'Classio-Next/proxy.ts'
  'Classio-Next/tests/phase3-auth.test.mjs'
  'Classio-Next/tests/phase33/README.md'
  'Classio-Next/tests/phase33/STAGE-D.md'
  'Classio-Next/tests/phase33/discover-fixtures.sql'
  'Classio-Next/tests/phase33/lifecycle-status.sql'
  'Classio-Next/tests/phase33/live-auth.mjs'
  'Classio-Next/tests/phase33/live-auth.test.mjs'
  'Classio-Next/tests/phase33/stage-d.mjs'
  'Classio-Next/tests/phase33/stage-d.test.mjs'
  'Classio-Next/tests/phase33/t08-fixtures.sql'
  'Classio-Next/tests/register-loader.mjs'
  'Classio-Next/tests/ts-loader.mjs'
  'docs/handover/.env.example'
  'docs/handover/README.md'
  'docs/handover/database.md'
  'docs/handover/mobile-roadmap.md'
  'docs/handover/security.md'
  'docs/handover/team-workflow.md'
  'docs/handover/validation.md'
)

git --literal-pathspecs add --dry-run -- @phase3Paths
# After approval:
git --literal-pathspecs add -- @phase3Paths
git diff --cached --check
git diff --cached --name-status
git diff --cached --stat
```

The literal pathspec flag protects the bracketed Next.js route filename. Check that the staged set matches the allowlist, contains no unrelated staging and leaves `supabase/migrations/` untouched.

Proposed commit command after the staged review and explicit approval:

```powershell
git commit -m "feat(auth): hand over Phase 3 staff authentication and security validation"
```

That historical interim commit was prepared while E06 was pending. Sharing the foundation follow-up, merging and deploying are separate approvals.
